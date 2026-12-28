import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { issueCreditPassportSchema } from '@ethio/validation';
import {
  generateEd25519KeyPair,
  signCanonicalPayload,
  verifyCanonicalSignature,
  type Ed25519KeyPairJwk,
} from '@ethio/crypto';
import { fromMinorUnits } from '@ethio/shared';
import { authMiddleware, type AppEnv } from '../middleware/auth.js';

let cachedDevKeyPair: Ed25519KeyPairJwk | null = null;

async function getSigningKeys(): Promise<Ed25519KeyPairJwk> {
  const privEnv = process.env.SIGNING_PRIVATE_KEY_JWK;
  const pubEnv = process.env.SIGNING_PUBLIC_KEY_JWK;
  const keyId = process.env.SIGNING_KEY_ID ?? 'ethio-key-2026-01';

  if (privEnv && pubEnv) {
    return {
      keyId,
      privateKeyJwk: JSON.parse(privEnv) as JsonWebKey,
      publicKeyJwk: JSON.parse(pubEnv) as JsonWebKey,
    };
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('SIGNING_PRIVATE_KEY_JWK and SIGNING_PUBLIC_KEY_JWK must be configured in production');
  }
  if (!cachedDevKeyPair) {
    cachedDevKeyPair = await generateEd25519KeyPair(`ethio-dev-${crypto.randomUUID().slice(0, 8)}`);
  }
  return cachedDevKeyPair;
}

export const creditPassportRoutes = new Hono<AppEnv>();

creditPassportRoutes.get('/', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const passports = await db
    .selectFrom('credit_passports')
    .selectAll()
    .where('farmer_id', '=', user.sub)
    .orderBy('issued_at', 'desc')
    .execute();
  return c.json({ passports });
});

creditPassportRoutes.post(
  '/issue',
  authMiddleware,
  zValidator('json', issueCreditPassportSchema),
  async (c) => {
    const db = c.get('db');
    const user = c.get('user')!;
    const body = c.req.valid('json');

    const farm = await db
      .selectFrom('farms')
      .selectAll()
      .where('id', '=', body.farmId)
      .executeTakeFirst();

    if (!farm) return c.json({ error: 'Farm not found' }, 404);
    if (farm.owner_id !== user.sub) return c.json({ error: 'Forbidden' }, 403);

    const [farmer, animals, transactions, production] = await Promise.all([
      db.selectFrom('users').select(['id', 'full_name', 'verified_at']).where('id', '=', user.sub).executeTakeFirstOrThrow(),
      db.selectFrom('animals').select(['species_code', 'breed_code', 'status']).where('farm_id', '=', farm.id).where('deleted_at', 'is', null).execute(),
      db.selectFrom('transactions').select(['type', 'total_minor']).where('farm_id', '=', farm.id).execute(),
      db.selectFrom('production_records').select(['product_type', 'quantity']).where('farm_id', '=', farm.id).execute(),
    ]);

    let incomeMinor = 0;
    let expenseMinor = 0;
    for (const t of transactions) {
      if (t.type === 'income') incomeMinor += Number(t.total_minor);
      else expenseMinor += Number(t.total_minor);
    }

    const speciesCounts: Record<string, number> = {};
    for (const a of animals) {
      speciesCounts[a.species_code] = (speciesCounts[a.species_code] ?? 0) + 1;
    }

    const issuedAt = new Date();
    const expiresAt = new Date(issuedAt.getTime() + body.validityDays * 86_400_000);
    const passportCode = `ELP-${issuedAt.getUTCFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

    const payload = {
      passportCode,
      schemaVersion: '1.0',
      farmerReference: farmer.id,
      farmerName: farmer.full_name,
      identityVerified: Boolean(farmer.verified_at),
      farm: {
        id: farm.id,
        name: farm.name,
        type: farm.farm_type,
        sizeHectares: farm.size_hectares,
      },
      livestockSummary: {
        totalRegisteredAnimals: animals.length,
        bySpecies: speciesCounts,
      },
      financialSummaryEtb: {
        totalIncome: fromMinorUnits(incomeMinor),
        totalExpenses: fromMinorUnits(expenseMinor),
        netCashFlow: fromMinorUnits(incomeMinor - expenseMinor),
        transactionCount: transactions.length,
      },
      productionRecordCount: production.length,
      vetHistoryIncluded: body.includeVetHistory,
      provenance: 'ETHIO LIVESTOCK AI Ledger & Registry',
      disclaimer: 'Not a credit score, proof of legal ownership, or automatic loan approval.',
      issuedAt: issuedAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
    };

    const keys = await getSigningKeys();
    const signed = await signCanonicalPayload(payload, keys.privateKeyJwk);

    await db
      .insertInto('signing_key_metadata')
      .values({
        key_id: keys.keyId,
        algorithm: 'Ed25519',
        public_key_jwk: keys.publicKeyJwk as Record<string, unknown>,
        status: 'active',
      })
      .onConflict((oc) => oc.column('key_id').doNothing())
      .execute();

    const passport = await db.transaction().execute(async (trx) => {
      await trx
        .insertInto('consent_records')
        .values({
          user_id: user.sub,
          consent_type: 'credit_passport_issuance',
          granted: true,
          metadata: { farmId: farm.id, passportCode },
        })
        .execute();

      return trx
        .insertInto('credit_passports')
        .values({
          passport_code: passportCode,
          farmer_id: user.sub,
          farm_id: farm.id,
          payload,
          canonical_hash: signed.canonicalHash,
          signature: signed.signature,
          key_id: keys.keyId,
          signature_version: 'v1',
          status: 'active',
          include_vet_history: body.includeVetHistory,
          issued_at: issuedAt,
          expires_at: expiresAt,
        })
        .returningAll()
        .executeTakeFirstOrThrow();
    });

    return c.json({ passport }, 201);
  }
);

creditPassportRoutes.post('/:id/revoke', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const id = c.req.param('id') ?? '';
  const updated = await db
    .updateTable('credit_passports')
    .set({ status: 'revoked', revoked_at: new Date() })
    .where('id', '=', id)
    .where('farmer_id', '=', user.sub)
    .returningAll()
    .executeTakeFirst();

  if (!updated) return c.json({ error: 'Passport not found' }, 404);
  return c.json({ passport: updated });
});

creditPassportRoutes.get('/:id/shares', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const shares = await db
    .selectFrom('passport_sharing_permissions')
    .selectAll()
    .where('passport_id', '=', c.req.param('id') ?? '')
    .where('farmer_id', '=', user.sub)
    .orderBy('created_at', 'desc')
    .execute();
  return c.json({ shares });
});

creditPassportRoutes.post('/:id/share', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const passportId = c.req.param('id') ?? '';
  const body = (await c.req.json()) as {
    recipientName: string;
    recipientType: 'bank' | 'mfi' | 'cooperative' | 'government' | 'other';
    purpose: string;
    allowedFields?: string[];
    validityDays?: number;
  };
  if (!body.recipientName || !body.recipientType || !body.purpose) {
    return c.json({ error: 'recipientName, recipientType, and purpose are required' }, 400);
  }

  const passport = await db
    .selectFrom('credit_passports')
    .select(['id', 'farmer_id'])
    .where('id', '=', passportId)
    .executeTakeFirst();
  if (!passport) return c.json({ error: 'Passport not found' }, 404);
  if (passport.farmer_id !== user.sub) return c.json({ error: 'Forbidden' }, 403);

  const share = await db
    .insertInto('passport_sharing_permissions')
    .values({
      passport_id: passportId,
      farmer_id: user.sub,
      recipient_name: body.recipientName,
      recipient_type: body.recipientType,
      purpose: body.purpose,
      allowed_fields: JSON.stringify(body.allowedFields ?? ['farm', 'livestockSummary', 'financialSummaryEtb']) as unknown as string[],
      expires_at: new Date(Date.now() + (body.validityDays ?? 30) * 86_400_000),
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return c.json({ share }, 201);
});

creditPassportRoutes.post('/shares/:shareId/withdraw', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const updated = await db
    .updateTable('passport_sharing_permissions')
    .set({ withdrawn_at: new Date() })
    .where('id', '=', c.req.param('shareId') ?? '')
    .where('farmer_id', '=', user.sub)
    .returningAll()
    .executeTakeFirst();

  if (!updated) return c.json({ error: 'Sharing permission not found' }, 404);
  return c.json({ share: updated });
});

creditPassportRoutes.get('/:id/access-logs', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const passport = await db
    .selectFrom('credit_passports')
    .select(['id', 'farmer_id'])
    .where('id', '=', c.req.param('id') ?? '')
    .executeTakeFirst();
  if (!passport) return c.json({ error: 'Passport not found' }, 404);
  if (passport.farmer_id !== user.sub) return c.json({ error: 'Forbidden' }, 403);

  const logs = await db
    .selectFrom('passport_access_logs')
    .selectAll()
    .where('passport_id', '=', passport.id)
    .orderBy('accessed_at', 'desc')
    .execute();
  return c.json({ logs });
});

export const verificationRoutes = new Hono<AppEnv>();

verificationRoutes.get('/keys', async (c) => {
  const db = c.get('db');
  const keys = await db.selectFrom('signing_key_metadata').selectAll().execute();
  if (keys.length === 0) {
    const dev = await getSigningKeys();
    return c.json({ keys: [{ key_id: dev.keyId, algorithm: 'Ed25519', public_key_jwk: dev.publicKeyJwk, status: 'active' }] });
  }
  return c.json({ keys });
});

verificationRoutes.get('/passport/:code', async (c) => {
  const db = c.get('db');
  const code = c.req.param('code');

  const passport = await db
    .selectFrom('credit_passports')
    .selectAll()
    .where('passport_code', '=', code)
    .executeTakeFirst();

  if (!passport) {
    return c.json({ authentic: false, reason: 'Credit Passport not found' }, 404);
  }

  const keyRow = await db
    .selectFrom('signing_key_metadata')
    .select('public_key_jwk')
    .where('key_id', '=', passport.key_id)
    .executeTakeFirst();

  const pubKey = (keyRow?.public_key_jwk as JsonWebKey | undefined) ?? (await getSigningKeys()).publicKeyJwk;
  const verifyRes = await verifyCanonicalSignature(
    passport.payload,
    passport.signature,
    pubKey,
    passport.canonical_hash
  );

  const isExpired = new Date(passport.expires_at).getTime() < Date.now();
  const isRevoked = passport.status === 'revoked';
  const authentic = verifyRes.valid && !isExpired && !isRevoked;
  const reason = isRevoked
    ? 'Passport has been revoked by the farmer'
    : isExpired
      ? 'Passport has expired'
      : verifyRes.reason ?? null;

  await db
    .insertInto('verification_events')
    .values({
      passport_id: passport.id,
      verifier_ip: c.req.header('CF-Connecting-IP') ?? 'local',
      valid: authentic,
      reason,
    })
    .execute();

  await db
    .insertInto('passport_access_logs')
    .values({
      passport_id: passport.id,
      accessor_type: 'public_qr',
      accessor_id: c.req.header('CF-Connecting-IP') ?? 'local',
      purpose: 'Public QR Verification',
    })
    .execute();

  const p = passport.payload as Record<string, unknown>;
  const publicSafeSummary = {
    passportCode: p.passportCode,
    schemaVersion: p.schemaVersion,
    identityVerified: p.identityVerified,
    livestockSummary: p.livestockSummary,
    financialSummaryEtb: p.financialSummaryEtb,
    issuedAt: p.issuedAt,
    expiresAt: p.expiresAt,
    disclaimer: p.disclaimer,
  };

  return c.json({
    authentic,
    status: passport.status,
    expired: isExpired,
    revoked: isRevoked,
    reason,
    canonicalHash: passport.canonical_hash,
    keyId: passport.key_id,
    publicSummary: publicSafeSummary,
  });
});
