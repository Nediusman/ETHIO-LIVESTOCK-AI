import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { createTransactionSchema } from '@ethio/validation';
import { calculateTax, fromMinorUnits, toMinorUnits } from '@ethio/shared';
import { authMiddleware, type AppEnv } from '../middleware/auth.js';

export const financeRoutes = new Hono<AppEnv>();

financeRoutes.use('*', authMiddleware);

financeRoutes.get('/transactions', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const rows = await db
    .selectFrom('transactions')
    .selectAll()
    .where('owner_id', '=', user.sub)
    .orderBy('occurred_at', 'desc')
    .limit(200)
    .execute();

  return c.json({
    transactions: rows.map((t) => ({
      ...t,
      amount: fromMinorUnits(Number(t.amount_minor)),
      tax: fromMinorUnits(Number(t.tax_minor)),
      total: fromMinorUnits(Number(t.total_minor)),
    })),
  });
});

financeRoutes.post('/transactions', zValidator('json', createTransactionSchema), async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = c.req.valid('json');

  const farm = await db.selectFrom('farms').select(['id', 'owner_id']).where('id', '=', body.farmId).executeTakeFirst();
  if (!farm) return c.json({ error: 'Farm not found' }, 404);
  if (farm.owner_id !== user.sub) return c.json({ error: 'Forbidden' }, 403);

  if (body.idempotencyKey) {
    const existing = await db
      .selectFrom('transactions')
      .selectAll()
      .where('idempotency_key', '=', body.idempotencyKey)
      .executeTakeFirst();
    if (existing) {
      return c.json({ transaction: existing, deduplicated: true }, 200);
    }
  }

  const calc = calculateTax(body.amount, body.taxRatePercent);
  const amountMinor = toMinorUnits(calc.subtotal);
  const taxMinor = toMinorUnits(calc.tax);
  const totalMinor = toMinorUnits(calc.total);

  const tx = await db.transaction().execute(async (trx) => {
    const inserted = await trx
      .insertInto('transactions')
      .values({
        farm_id: body.farmId,
        owner_id: user.sub,
        type: body.type,
        category: body.category,
        amount_minor: amountMinor,
        currency: body.currency,
        tax_rate_percent: body.taxRatePercent,
        tax_minor: taxMinor,
        total_minor: totalMinor,
        description: body.description,
        counterparty: body.counterparty ?? null,
        idempotency_key: body.idempotencyKey ?? null,
        occurred_at: body.occurredAt ? new Date(body.occurredAt) : new Date(),
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    await trx
      .insertInto('audit_logs')
      .values({
        user_id: user.sub,
        action: `finance.${body.type}.created`,
        resource_type: 'transaction',
        resource_id: inserted.id,
        details: { totalMinor, currency: body.currency },
      })
      .execute();

    return inserted;
  });

  return c.json(
    {
      transaction: {
        ...tx,
        amount: calc.subtotal,
        tax: calc.tax,
        total: calc.total,
      },
    },
    201
  );
});

financeRoutes.get('/summary', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const rows = await db
    .selectFrom('transactions')
    .select(['type', 'total_minor'])
    .where('owner_id', '=', user.sub)
    .execute();

  let incomeMinor = 0;
  let expenseMinor = 0;
  for (const r of rows) {
    const val = Number(r.total_minor);
    if (r.type === 'income') incomeMinor += val;
    else expenseMinor += val;
  }

  return c.json({
    currency: 'ETB',
    totalIncome: fromMinorUnits(incomeMinor),
    totalExpenses: fromMinorUnits(expenseMinor),
    netProfit: fromMinorUnits(incomeMinor - expenseMinor),
    transactionCount: rows.length,
  });
});

financeRoutes.get('/export.csv', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const rows = await db
    .selectFrom('transactions')
    .selectAll()
    .where('owner_id', '=', user.sub)
    .orderBy('occurred_at', 'desc')
    .execute();

  const header = 'id,type,category,amount,tax,total,currency,description,occurred_at\n';
  const lines = rows
    .map((r) =>
      [
        r.id,
        r.type,
        JSON.stringify(r.category),
        fromMinorUnits(Number(r.amount_minor)),
        fromMinorUnits(Number(r.tax_minor)),
        fromMinorUnits(Number(r.total_minor)),
        r.currency,
        JSON.stringify(r.description),
        new Date(r.occurred_at).toISOString(),
      ].join(',')
    )
    .join('\n');

  c.header('Content-Type', 'text/csv; charset=utf-8');
  c.header('Content-Disposition', 'attachment; filename="ethio-livestock-finance.csv"');
  return c.body(header + lines);
});

financeRoutes.get('/invoices', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const invoices = await db
    .selectFrom('invoices')
    .selectAll()
    .where('owner_id', '=', user.sub)
    .orderBy('issued_at', 'desc')
    .execute();

  return c.json({
    invoices: invoices.map((inv) => ({
      ...inv,
      subtotal: fromMinorUnits(Number(inv.subtotal_minor)),
      tax: fromMinorUnits(Number(inv.tax_minor)),
      total: fromMinorUnits(Number(inv.total_minor)),
    })),
  });
});

financeRoutes.post('/invoices', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = (await c.req.json()) as {
    farmId: string;
    customerName: string;
    amount: number;
    taxRatePercent?: number;
    currency?: string;
    dueAt?: string;
  };
  if (!body.farmId || !body.customerName || !body.amount || body.amount <= 0) {
    return c.json({ error: 'farmId, customerName, and positive amount are required' }, 400);
  }
  const farm = await db.selectFrom('farms').select(['id', 'owner_id']).where('id', '=', body.farmId).executeTakeFirst();
  if (!farm || farm.owner_id !== user.sub) return c.json({ error: 'Forbidden' }, 403);

  const calc = calculateTax(body.amount, body.taxRatePercent ?? 0);
  const invoiceNumber = `INV-${new Date().getUTCFullYear()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;

  const invoice = await db
    .insertInto('invoices')
    .values({
      farm_id: body.farmId,
      owner_id: user.sub,
      invoice_number: invoiceNumber,
      customer_name: body.customerName,
      subtotal_minor: toMinorUnits(calc.subtotal),
      tax_minor: toMinorUnits(calc.tax),
      total_minor: toMinorUnits(calc.total),
      currency: body.currency ?? 'ETB',
      status: 'issued',
      due_at: body.dueAt ? new Date(body.dueAt) : null,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return c.json({ invoice: { ...invoice, ...calc } }, 201);
});
