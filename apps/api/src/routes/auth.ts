import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { registerSchema, loginSchema } from '@ethio/validation';
import { hashPassword, verifyPassword } from '../lib/password.js';
import { hashSessionToken, signJwt } from '../lib/jwt.js';
import { authMiddleware, extractAuthToken, type AppEnv } from '../middleware/auth.js';

export const authRoutes = new Hono<AppEnv>();

authRoutes.post('/register', zValidator('json', registerSchema), async (c) => {
  const db = c.get('db');
  const body = c.req.valid('json');

  if (body.email) {
    const existing = await db
      .selectFrom('users')
      .select('id')
      .where('email', '=', body.email.toLowerCase())
      .executeTakeFirst();
    if (existing) return c.json({ error: 'Email already registered' }, 409);
  }
  if (body.phone) {
    const existing = await db
      .selectFrom('users')
      .select('id')
      .where('phone', '=', body.phone)
      .executeTakeFirst();
    if (existing) return c.json({ error: 'Phone number already registered' }, 409);
  }

  const passwordHash = await hashPassword(body.password);

  const user = await db.transaction().execute(async (trx) => {
    const created = await trx
      .insertInto('users')
      .values({
        email: body.email ? body.email.toLowerCase() : null,
        phone: body.phone ?? null,
        password_hash: passwordHash,
        full_name: body.fullName,
        preferred_language: body.preferredLanguage,
        calendar_preference: 'ethiopian',
        status: 'active',
      })
      .returning(['id', 'email', 'phone', 'full_name', 'preferred_language', 'calendar_preference', 'status'])
      .executeTakeFirstOrThrow();

    const roleRow = await trx
      .selectFrom('roles')
      .select('id')
      .where('code', '=', body.role)
      .executeTakeFirst();

    if (roleRow) {
      await trx
        .insertInto('user_roles')
        .values({ user_id: created.id, role_id: roleRow.id })
        .execute();
    }

    await trx
      .insertInto('audit_logs')
      .values({
        user_id: created.id,
        action: 'user.registered',
        resource_type: 'user',
        resource_id: created.id,
        details: { role: body.role },
      })
      .execute();

    return created;
  });

  const token = await signJwt(
    { sub: user.id, roles: [body.role], lang: user.preferred_language },
    c.get('jwtSecret')
  );

  const tokenHash = await hashSessionToken(token);
  await db
    .insertInto('sessions')
    .values({
      user_id: user.id,
      token_hash: tokenHash,
      expires_at: new Date(Date.now() + 7 * 86_400_000),
      ip_address: c.req.header('CF-Connecting-IP') ?? c.req.header('x-forwarded-for') ?? null,
      user_agent: c.req.header('User-Agent') ?? null,
    })
    .execute();

  c.header(
    'Set-Cookie',
    `ethio_session=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=604800`
  );

  return c.json({ user, roles: [body.role], token }, 201);
});

authRoutes.post('/login', zValidator('json', loginSchema), async (c) => {
  const db = c.get('db');
  const { identifier, password } = c.req.valid('json');
  const normalized = identifier.trim().toLowerCase();

  const user = await db
    .selectFrom('users')
    .selectAll()
    .where((eb) => eb.or([eb('email', '=', normalized), eb('phone', '=', identifier.trim())]))
    .where('deleted_at', 'is', null)
    .executeTakeFirst();

  if (!user || !(await verifyPassword(password, user.password_hash))) {
    return c.json({ error: 'Invalid credentials' }, 401);
  }

  if (user.status !== 'active') {
    return c.json({ error: 'Account is suspended or inactive' }, 403);
  }

  const roleRows = await db
    .selectFrom('user_roles')
    .innerJoin('roles', 'roles.id', 'user_roles.role_id')
    .select('roles.code')
    .where('user_roles.user_id', '=', user.id)
    .execute();

  const roles = roleRows.map((r) => r.code);
  const token = await signJwt(
    { sub: user.id, roles, lang: user.preferred_language },
    c.get('jwtSecret')
  );

  const tokenHash = await hashSessionToken(token);
  await db
    .insertInto('sessions')
    .values({
      user_id: user.id,
      token_hash: tokenHash,
      expires_at: new Date(Date.now() + 7 * 86_400_000),
      ip_address: c.req.header('CF-Connecting-IP') ?? c.req.header('x-forwarded-for') ?? null,
      user_agent: c.req.header('User-Agent') ?? null,
    })
    .execute();

  c.header(
    'Set-Cookie',
    `ethio_session=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=604800`
  );

  return c.json({
    user: {
      id: user.id,
      email: user.email,
      phone: user.phone,
      full_name: user.full_name,
      preferred_language: user.preferred_language,
      calendar_preference: user.calendar_preference,
    },
    roles,
    token,
  });
});

authRoutes.get('/me', authMiddleware, async (c) => {
  const db = c.get('db');
  const jwtUser = c.get('user')!;
  const user = await db
    .selectFrom('users')
    .select(['id', 'email', 'phone', 'full_name', 'preferred_language', 'calendar_preference', 'status'])
    .where('id', '=', jwtUser.sub)
    .executeTakeFirst();

  if (!user) return c.json({ error: 'User not found' }, 404);
  return c.json({ user, roles: jwtUser.roles });
});

authRoutes.get('/export-my-data', authMiddleware, async (c) => {
  const db = c.get('db');
  const jwtUser = c.get('user')!;

  const [user, farms, animals, transactions, passports] = await Promise.all([
    db
      .selectFrom('users')
      .select(['id', 'email', 'phone', 'full_name', 'preferred_language', 'calendar_preference', 'created_at'])
      .where('id', '=', jwtUser.sub)
      .executeTakeFirst(),
    db.selectFrom('farms').selectAll().where('owner_id', '=', jwtUser.sub).execute(),
    db.selectFrom('animals').selectAll().where('owner_id', '=', jwtUser.sub).execute(),
    db.selectFrom('transactions').selectAll().where('owner_id', '=', jwtUser.sub).execute(),
    db.selectFrom('credit_passports').select(['id', 'passport_code', 'status', 'issued_at', 'expires_at']).where('farmer_id', '=', jwtUser.sub).execute(),
  ]);

  return c.json({
    exportedAt: new Date().toISOString(),
    user,
    farms,
    animals,
    transactions,
    creditPassports: passports,
  });
});

authRoutes.post('/logout', async (c) => {
  const token = extractAuthToken(c);
  if (token) {
    const db = c.get('db');
    const tokenHash = await hashSessionToken(token);
    await db
      .updateTable('sessions')
      .set({ revoked_at: new Date() })
      .where('token_hash', '=', tokenHash)
      .execute();
  }
  c.header('Set-Cookie', 'ethio_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
  return c.json({ ok: true });
});
