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
  const farmId = c.req.query('farmId');

  const [rows, invoices, payments] = await Promise.all([
    db
      .selectFrom('transactions')
      .select(['type', 'category', 'total_minor'])
      .where('owner_id', '=', user.sub)
      .$if(Boolean(farmId), (qb) => qb.where('farm_id', '=', farmId!))
      .execute(),
    db
      .selectFrom('invoices')
      .select(['id', 'total_minor', 'status'])
      .where('owner_id', '=', user.sub)
      .$if(Boolean(farmId), (qb) => qb.where('farm_id', '=', farmId!))
      .execute(),
    db
      .selectFrom('payments')
      .select(['invoice_id', 'amount_minor'])
      .where('owner_id', '=', user.sub)
      .$if(Boolean(farmId), (qb) => qb.where('farm_id', '=', farmId!))
      .execute(),
  ]);

  let incomeMinor = 0;
  let expenseMinor = 0;
  const byCategory: Record<string, { income: number; expense: number }> = {};
  for (const r of rows) {
    const val = Number(r.total_minor);
    if (!byCategory[r.category]) byCategory[r.category] = { income: 0, expense: 0 };
    if (r.type === 'income') {
      incomeMinor += val;
      byCategory[r.category].income = fromMinorUnits(toMinorUnits(byCategory[r.category].income) + val);
    } else {
      expenseMinor += val;
      byCategory[r.category].expense = fromMinorUnits(toMinorUnits(byCategory[r.category].expense) + val);
    }
  }

  const paidByInv = new Map<string, number>();
  for (const p of payments) {
    paidByInv.set(p.invoice_id, (paidByInv.get(p.invoice_id) ?? 0) + Number(p.amount_minor));
  }
  let outstandingMinor = 0;
  for (const inv of invoices) {
    const paid = paidByInv.get(inv.id) ?? 0;
    outstandingMinor += Math.max(0, Number(inv.total_minor) - paid);
  }

  return c.json({
    currency: 'ETB',
    totalIncome: fromMinorUnits(incomeMinor),
    totalExpenses: fromMinorUnits(expenseMinor),
    netProfit: fromMinorUnits(incomeMinor - expenseMinor),
    outstandingInvoicesEtb: fromMinorUnits(outstandingMinor),
    byCategory,
    transactionCount: rows.length,
  });
});

// Budgets (actual vs planned)
financeRoutes.get('/budgets', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const [budgets, txs] = await Promise.all([
    db.selectFrom('budgets').selectAll().where('owner_id', '=', user.sub).orderBy('created_at', 'desc').execute(),
    db.selectFrom('transactions').select(['category', 'type', 'total_minor']).where('owner_id', '=', user.sub).where('type', '=', 'expense').execute(),
  ]);

  const spentByCategory = new Map<string, number>();
  for (const t of txs) {
    spentByCategory.set(t.category, (spentByCategory.get(t.category) ?? 0) + Number(t.total_minor));
  }

  return c.json({
    budgets: budgets.map((b) => {
      const planned = fromMinorUnits(Number(b.planned_minor));
      const actual = fromMinorUnits(spentByCategory.get(b.category) ?? 0);
      return {
        ...b,
        planned,
        actual,
        remaining: fromMinorUnits(Number(b.planned_minor) - (spentByCategory.get(b.category) ?? 0)),
      };
    }),
  });
});

financeRoutes.post('/budgets', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = (await c.req.json()) as {
    farmId: string;
    category: string;
    periodType?: 'monthly' | 'annual';
    periodLabel: string;
    plannedAmount: number;
  };
  if (!body.farmId || !body.category || !body.periodLabel || !body.plannedAmount || body.plannedAmount <= 0) {
    return c.json({ error: 'farmId, category, periodLabel, and positive plannedAmount are required' }, 400);
  }
  const farm = await db.selectFrom('farms').select(['id', 'owner_id']).where('id', '=', body.farmId).executeTakeFirst();
  if (!farm || farm.owner_id !== user.sub) return c.json({ error: 'Forbidden' }, 403);

  const budget = await db
    .insertInto('budgets')
    .values({
      farm_id: body.farmId,
      owner_id: user.sub,
      category: body.category,
      period_type: body.periodType ?? 'monthly',
      period_label: body.periodLabel,
      planned_minor: toMinorUnits(body.plannedAmount),
      currency: 'ETB',
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return c.json({ budget: { ...budget, planned: body.plannedAmount } }, 201);
});

// Invoice Partial / Full Payments
financeRoutes.get('/invoices/:id/payments', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const invoiceId = c.req.param('id') ?? '';
  const inv = await db.selectFrom('invoices').selectAll().where('id', '=', invoiceId).executeTakeFirst();
  if (!inv) return c.json({ error: 'Invoice not found' }, 404);
  if (inv.owner_id !== user.sub) return c.json({ error: 'Forbidden' }, 403);

  const payments = await db.selectFrom('payments').selectAll().where('invoice_id', '=', invoiceId).orderBy('paid_at', 'desc').execute();
  const paidMinor = payments.reduce((s, p) => s + Number(p.amount_minor), 0);

  return c.json({
    invoiceTotal: fromMinorUnits(Number(inv.total_minor)),
    paidAmount: fromMinorUnits(paidMinor),
    outstandingBalance: fromMinorUnits(Math.max(0, Number(inv.total_minor) - paidMinor)),
    payments: payments.map((p) => ({ ...p, amount: fromMinorUnits(Number(p.amount_minor)) })),
  });
});

financeRoutes.post('/invoices/:id/payments', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const invoiceId = c.req.param('id') ?? '';
  const body = (await c.req.json()) as { amount: number; paymentMethod?: string; referenceNumber?: string };
  if (!body.amount || body.amount <= 0) {
    return c.json({ error: 'Positive payment amount is required' }, 400);
  }

  const inv = await db.selectFrom('invoices').selectAll().where('id', '=', invoiceId).executeTakeFirst();
  if (!inv) return c.json({ error: 'Invoice not found' }, 404);
  if (inv.owner_id !== user.sub) return c.json({ error: 'Forbidden' }, 403);

  const payMinor = toMinorUnits(body.amount);

  const result = await db.transaction().execute(async (trx) => {
    const existing = await trx.selectFrom('payments').select('amount_minor').where('invoice_id', '=', invoiceId).execute();
    const alreadyPaid = existing.reduce((s, p) => s + Number(p.amount_minor), 0);
    const totalMinor = Number(inv.total_minor);
    if (alreadyPaid + payMinor > totalMinor) {
      throw new Error('Payment exceeds remaining invoice balance');
    }

    const payment = await trx
      .insertInto('payments')
      .values({
        invoice_id: invoiceId,
        farm_id: inv.farm_id,
        owner_id: user.sub,
        amount_minor: payMinor,
        currency: inv.currency,
        payment_method: body.paymentMethod ?? 'cash',
        reference_number: body.referenceNumber ?? null,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    const newPaid = alreadyPaid + payMinor;
    const newStatus = newPaid >= totalMinor ? 'paid' : 'partial';
    await trx.updateTable('invoices').set({ status: newStatus }).where('id', '=', invoiceId).execute();

    return {
      payment: { ...payment, amount: body.amount },
      invoiceStatus: newStatus,
      outstandingBalance: fromMinorUnits(totalMinor - newPaid),
    };
  });

  return c.json(result, 201);
});

// Exchange Rates
financeRoutes.get('/exchange-rates', async (c) => {
  const db = c.get('db');
  const rates = await db.selectFrom('exchange_rates').selectAll().orderBy('effective_at', 'desc').execute();
  return c.json({ rates });
});

financeRoutes.post('/exchange-rates', async (c) => {
  const db = c.get('db');
  const body = (await c.req.json()) as { baseCurrency?: string; targetCurrency: string; rate: number };
  if (!body.targetCurrency || !body.rate || body.rate <= 0) {
    return c.json({ error: 'targetCurrency and positive rate are required' }, 400);
  }
  const rate = await db
    .insertInto('exchange_rates')
    .values({
      base_currency: body.baseCurrency ?? 'ETB',
      target_currency: body.targetCurrency.toUpperCase(),
      rate: body.rate,
      source: 'user_configured',
    })
    .returningAll()
    .executeTakeFirstOrThrow();
  return c.json({ rate }, 201);
});

// Excel (TSV Spreadsheet) & PDF Exports
financeRoutes.get('/export.xls', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const rows = await db.selectFrom('transactions').selectAll().where('owner_id', '=', user.sub).orderBy('occurred_at', 'desc').execute();

  const header = 'ID\tType\tCategory\tAmount\tTax\tTotal\tCurrency\tDescription\tOccurred At\n';
  const lines = rows
    .map((r) =>
      [
        r.id,
        r.type,
        r.category,
        fromMinorUnits(Number(r.amount_minor)),
        fromMinorUnits(Number(r.tax_minor)),
        fromMinorUnits(Number(r.total_minor)),
        r.currency,
        r.description.replace(/[\t\r\n]+/g, ' '),
        new Date(r.occurred_at).toISOString(),
      ].join('\t')
    )
    .join('\n');

  c.header('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
  c.header('Content-Disposition', 'attachment; filename="ethio-livestock-finance.xls"');
  return c.body(header + lines);
});

financeRoutes.get('/export.pdf', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const rows = await db.selectFrom('transactions').selectAll().where('owner_id', '=', user.sub).orderBy('occurred_at', 'desc').limit(30).execute();

  let incomeMinor = 0;
  let expenseMinor = 0;
  for (const r of rows) {
    if (r.type === 'income') incomeMinor += Number(r.total_minor);
    else expenseMinor += Number(r.total_minor);
  }

  const lines = [
    'ETHIO LIVESTOCK AI - Financial Summary Report (ETB)',
    `Total Income: ETB ${fromMinorUnits(incomeMinor).toFixed(2)}`,
    `Total Expenses: ETB ${fromMinorUnits(expenseMinor).toFixed(2)}`,
    `Net Profit: ETB ${fromMinorUnits(incomeMinor - expenseMinor).toFixed(2)}`,
    '------------------------------------------------------------',
    ...rows.map(
      (r) =>
        `${new Date(r.occurred_at).toISOString().slice(0, 10)} | ${r.type.toUpperCase()} | ${r.category} | ${r.currency} ${fromMinorUnits(Number(r.total_minor)).toFixed(2)}`
    ),
  ];

  const escaped = lines.map((l, idx) => `BT /F1 10 Tf 40 ${760 - idx * 14} Td (${l.replace(/[()\\]/g, '')}) Tj ET`).join('\n');
  const pdf = `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj
4 0 obj << /Length ${escaped.length} >> stream
${escaped}
endstream endobj
5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj
xref
0 6
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000241 00000 n 
trailer << /Size 6 /Root 1 0 R >>
startxref
${320 + escaped.length}
%%EOF`;

  c.header('Content-Type', 'application/pdf');
  c.header('Content-Disposition', 'attachment; filename="ethio-livestock-finance.pdf"');
  return c.body(pdf);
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
