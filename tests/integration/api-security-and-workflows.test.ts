import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDbFromConnectionString } from '@ethio/database';
import { createApiApp } from '../../apps/api/src/app.js';
import { signJwt } from '../../apps/api/src/lib/jwt.js';
import { createRateLimiter } from '../../apps/api/src/middleware/rate-limit.js';

const DATABASE_URL =
  process.env.DATABASE_URL ?? 'postgresql://ethio:ethio_dev_password@localhost:5433/ethio_livestock_ai';

describe('ETHIO LIVESTOCK AI — Full API & Security Integration Tests', () => {
  const db = createDbFromConnectionString(DATABASE_URL);
  const app = createApiApp({
    getDb: () => db,
    jwtSecret: 'integration-test-jwt-secret-minimum-32-chars',
  });

  const suffix = crypto.randomUUID().slice(0, 8);
  let farmerAToken = '';
  let farmerBToken = '';
  let vetToken = '';
  let farmAId = '';
  let reportId = '';
  let passportCode = '';
  let passportId = '';

  beforeAll(async () => {
    // Ensure DB is reachable
    await db.selectFrom('roles').select('code').limit(1).execute();
  });

  afterAll(async () => {
    await db.destroy();
  });

  it('registers Farmer A, Farmer B, and a Veterinarian', async () => {
    const resA = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `farmerA-${suffix}@ethio.et`,
        password: 'Password123!',
        fullName: 'Abebe Farmer A',
        role: 'farmer',
        preferredLanguage: 'am',
      }),
    });
    expect(resA.status).toBe(201);
    farmerAToken = ((await resA.json()) as { token: string }).token;

    const resB = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `farmerB-${suffix}@ethio.et`,
        password: 'Password123!',
        fullName: 'Kebede Farmer B',
        role: 'farmer',
        preferredLanguage: 'om',
      }),
    });
    expect(resB.status).toBe(201);
    farmerBToken = ((await resB.json()) as { token: string }).token;

    const resVet = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `vet-${suffix}@ethio.et`,
        password: 'Password123!',
        fullName: 'Dr. Tigist Vet',
        role: 'veterinarian',
        preferredLanguage: 'en',
      }),
    });
    expect(resVet.status).toBe(201);
    vetToken = ((await resVet.json()) as { token: string }).token;
  });

  it('creates a farm for Farmer A and enforces tenant isolation against Farmer B', async () => {
    const createRes = await app.request('/api/v1/farms', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${farmerAToken}`,
      },
      body: JSON.stringify({
        name: 'Borana Ranch',
        farmType: 'pastoralist',
        localityName: 'Yabello',
      }),
    });
    expect(createRes.status).toBe(201);
    farmAId = ((await createRes.json()) as { farm: { id: string } }).farm.id;

    // Farmer B must not be able to read Farmer A's farm
    const forbiddenRead = await app.request(`/api/v1/farms/${farmAId}`, {
      headers: { Authorization: `Bearer ${farmerBToken}` },
    });
    expect(forbiddenRead.status).toBe(403);
  });

  it('registers livestock and production records and runs AI forecast', async () => {
    const animalRes = await app.request('/api/v1/livestock/animals', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${farmerAToken}`,
      },
      body: JSON.stringify({
        farmId: farmAId,
        species: 'cattle',
        breedCode: 'CAT-BOR',
        tagNumber: `BOR-${suffix}`,
        name: 'Boran Queen',
        sex: 'female',
        weightKg: 380,
      }),
    });
    expect(animalRes.status).toBe(201);

    // Log 3 milk production records to enable forecasting
    for (const qty of [12, 14, 16]) {
      const prodRes = await app.request('/api/v1/livestock/production', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${farmerAToken}`,
        },
        body: JSON.stringify({
          farmId: farmAId,
          species: 'cattle',
          productType: 'milk_liters',
          quantity: qty,
          unit: 'liters',
        }),
      });
      expect(prodRes.status).toBe(201);
    }

    const forecastRes = await app.request('/api/v1/ai/forecast?productType=milk_liters&days=30', {
      headers: { Authorization: `Bearer ${farmerAToken}` },
    });
    expect(forecastRes.status).toBe(200);
    const fJson = (await forecastRes.json()) as { forecast: { sufficientData: boolean; predictedValue: number } };
    expect(fJson.forecast.sufficientData).toBe(true);
    expect(fJson.forecast.predictedValue).toBeGreaterThan(10);
  });

  it('enforces veterinarian-only authorization for clinical diagnoses', async () => {
    const concernRes = await app.request('/api/v1/veterinary/concerns', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${farmerAToken}`,
      },
      body: JSON.stringify({
        farmId: farmAId,
        symptoms: ['fever', 'reduced appetite'],
        severity: 'high',
      }),
    });
    expect(concernRes.status).toBe(201);
    reportId = ((await concernRes.json()) as { report: { id: string } }).report.id;

    // Farmer must be rejected (403)
    const farmerDiag = await app.request('/api/v1/veterinary/diagnose', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${farmerAToken}`,
      },
      body: JSON.stringify({
        diseaseReportId: reportId,
        diagnosis: 'Self diagnosis',
        statusLevel: 'vet_assessed',
        treatmentPlan: 'None',
      }),
    });
    expect(farmerDiag.status).toBe(403);

    // Veterinarian succeeds (200)
    const vetDiag = await app.request('/api/v1/veterinary/diagnose', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${vetToken}`,
      },
      body: JSON.stringify({
        diseaseReportId: reportId,
        diagnosis: 'Suspected bovine respiratory infection',
        statusLevel: 'vet_assessed',
        treatmentPlan: 'Oxytetracycline 10% for 5 days + hydration',
        medications: [{ name: 'Oxytetracycline', dosage: '10ml IM', durationDays: 5 }],
      }),
    });
    expect(vetDiag.status).toBe(200);
  });

  it('prevents duplicate financial transactions via idempotency key and computes P&L', async () => {
    const idemKey = crypto.randomUUID();
    const txPayload = {
      farmId: farmAId,
      type: 'income',
      category: 'milk_sales',
      amount: 1500.25,
      taxRatePercent: 0,
      description: 'Weekly cooperative milk delivery',
      idempotencyKey: idemKey,
    };

    const first = await app.request('/api/v1/finance/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${farmerAToken}` },
      body: JSON.stringify(txPayload),
    });
    expect(first.status).toBe(201);

    const duplicate = await app.request('/api/v1/finance/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${farmerAToken}` },
      body: JSON.stringify(txPayload),
    });
    expect(duplicate.status).toBe(200);
    expect(((await duplicate.json()) as { deduplicated?: boolean }).deduplicated).toBe(true);

    const summary = await app.request('/api/v1/finance/summary', {
      headers: { Authorization: `Bearer ${farmerAToken}` },
    });
    expect(summary.status).toBe(200);
    const sJson = (await summary.json()) as { totalIncome: number; transactionCount: number };
    expect(sJson.totalIncome).toBe(1500.25);
    expect(sJson.transactionCount).toBe(1);
  });

  it('issues an Ed25519-signed Credit Passport, verifies it publicly, and invalidates after revocation', async () => {
    const issueRes = await app.request('/api/v1/credit-passports/issue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${farmerAToken}` },
      body: JSON.stringify({
        farmId: farmAId,
        consentGranted: true,
        includeVetHistory: true,
        validityDays: 90,
      }),
    });
    expect(issueRes.status).toBe(201);
    const issued = (await issueRes.json()) as { passport: { id: string; passport_code: string } };
    passportId = issued.passport.id;
    passportCode = issued.passport.passport_code;

    const verifyOk = await app.request(`/api/v1/verification/passport/${passportCode}`);
    expect(verifyOk.status).toBe(200);
    expect(((await verifyOk.json()) as { authentic: boolean }).authentic).toBe(true);

    const revokeRes = await app.request(`/api/v1/credit-passports/${passportId}/revoke`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${farmerAToken}` },
    });
    expect(revokeRes.status).toBe(200);

    const verifyRevoked = await app.request(`/api/v1/verification/passport/${passportCode}`);
    expect(verifyRevoked.status).toBe(200);
    const rJson = (await verifyRevoked.json()) as { authentic: boolean; revoked: boolean };
    expect(rJson.authentic).toBe(false);
    expect(rJson.revoked).toBe(true);
  });

  it('deduplicates offline sync batch operations via idempotencyKey', async () => {
    const opId = crypto.randomUUID();
    const idemKey = crypto.randomUUID();
    const entityId = crypto.randomUUID();
    const batch = {
      deviceId: 'test-android-device-1',
      operations: [
        {
          id: opId,
          idempotencyKey: idemKey,
          entityType: 'animal',
          entityId,
          operationType: 'create',
          payload: { tagNumber: 'OFF-1' },
          createdAt: new Date().toISOString(),
        },
      ],
    };

    const res1 = await app.request('/api/v1/sync/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${farmerAToken}` },
      body: JSON.stringify(batch),
    });
    expect(res1.status).toBe(200);
    expect(((await res1.json()) as { applied: string[] }).applied).toEqual([opId]);

    const res2 = await app.request('/api/v1/sync/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${farmerAToken}` },
      body: JSON.stringify(batch),
    });
    expect(res2.status).toBe(200);
    expect(((await res2.json()) as { duplicates: string[] }).duplicates).toEqual([opId]);
  });

  it('creates decimal-safe invoices and returns NVI vaccines & multi-engine catalog search', async () => {
    const invRes = await app.request('/api/v1/finance/invoices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${farmerAToken}` },
      body: JSON.stringify({
        farmId: farmAId,
        customerName: 'Addis Dairy Cooperative',
        amount: 2000,
        taxRatePercent: 15,
      }),
    });
    expect(invRes.status).toBe(201);
    const invJson = (await invRes.json()) as { invoice: { total: number; tax: number; invoice_number: string } };
    expect(invJson.invoice.tax).toBe(300);
    expect(invJson.invoice.total).toBe(2300);

    const vacRes = await app.request('/api/v1/search/vaccines?species=cattle');
    expect(vacRes.status).toBe(200);
    const vacJson = (await vacRes.json()) as { schedules: Array<{ code: string }> };
    expect(vacJson.schedules.length).toBeGreaterThanOrEqual(5);

    const searchRes = await app.request('/api/v1/search/multi?q=Boran&engines=ethio-catalog');
    expect(searchRes.status).toBe(200);
    const searchJson = (await searchRes.json()) as { totalResults: number };
    expect(searchJson.totalResults).toBeGreaterThan(0);
  });

  it('enforces cross-tenant isolation across livestock, finance, credit passports, and admin RBAC', async () => {
    // Farmer B cannot register an animal, transaction, invoice, or passport on Farmer A's farm
    const crossAnimal = await app.request('/api/v1/livestock/animals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${farmerBToken}` },
      body: JSON.stringify({
        farmId: farmAId,
        species: 'cattle',
        tagNumber: `CROSS-${suffix}`,
        sex: 'male',
      }),
    });
    expect(crossAnimal.status).toBe(403);

    const crossTx = await app.request('/api/v1/finance/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${farmerBToken}` },
      body: JSON.stringify({
        farmId: farmAId,
        type: 'expense',
        category: 'feed',
        amount: 500,
        description: 'Unauthorized cross-tenant expense',
      }),
    });
    expect(crossTx.status).toBe(403);

    const crossPassport = await app.request('/api/v1/credit-passports/issue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${farmerBToken}` },
      body: JSON.stringify({
        farmId: farmAId,
        consentGranted: true,
      }),
    });
    expect(crossPassport.status).toBe(403);

    // Farmer and Veterinarian cannot access government admin overview
    const farmerAdmin = await app.request('/api/v1/admin/overview', {
      headers: { Authorization: `Bearer ${farmerAToken}` },
    });
    expect(farmerAdmin.status).toBe(403);

    const vetAdmin = await app.request('/api/v1/admin/overview', {
      headers: { Authorization: `Bearer ${vetToken}` },
    });
    expect(vetAdmin.status).toBe(403);
  });

  it('rejects invalid, expired, and revoked sessions while accepting valid sessions', async () => {
    // 1. Valid session works
    const meValid = await app.request('/api/v1/auth/me', {
      headers: { Authorization: `Bearer ${farmerBToken}` },
    });
    expect(meValid.status).toBe(200);

    // 2. Invalid / malformed token rejected
    const meInvalid = await app.request('/api/v1/auth/me', {
      headers: { Authorization: 'Bearer invalid.jwt.token' },
    });
    expect(meInvalid.status).toBe(401);

    // 3. Expired JWT rejected
    const expiredJwt = await signJwt(
      { sub: '00000000-0000-0000-0000-000000000000', roles: ['farmer'], lang: 'en' },
      'integration-test-jwt-secret-minimum-32-chars',
      -60
    );
    const meExpired = await app.request('/api/v1/auth/me', {
      headers: { Authorization: `Bearer ${expiredJwt}` },
    });
    expect(meExpired.status).toBe(401);

    // 4. Logout revokes session in PostgreSQL `sessions` table -> subsequent use returns 401
    const logoutRes = await app.request('/api/v1/auth/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${farmerBToken}` },
    });
    expect(logoutRes.status).toBe(200);

    const meRevoked = await app.request('/api/v1/auth/me', {
      headers: { Authorization: `Bearer ${farmerBToken}` },
    });
    expect(meRevoked.status).toBe(401);
  });

  it('supports Cloudflare KV rate limiting and safe fallback when KV throws', async () => {
    const kvStore = new Map<string, string>();
    const mockKv = {
      get: async (k: string) => kvStore.get(k) ?? null,
      put: async (k: string, v: string) => {
        kvStore.set(k, v);
      },
    };
    const limiter = createRateLimiter({ maxRequests: 2, windowMs: 60_000, getKv: () => mockKv });
    const brokenKvLimiter = createRateLimiter({
      maxRequests: 5,
      windowMs: 60_000,
      getKv: () => ({
        get: async () => {
          throw new Error('KV unavailable');
        },
        put: async () => {
          throw new Error('KV unavailable');
        },
      }),
    });

    const testApp = createApiApp({
      getDb: () => db,
      jwtSecret: 'integration-test-jwt-secret-minimum-32-chars',
    });
    testApp.use('/limited', limiter);
    testApp.get('/limited', (c) => c.json({ ok: true }));
    testApp.use('/fallback', brokenKvLimiter);
    testApp.get('/fallback', (c) => c.json({ ok: true }));

    expect((await testApp.request('/limited')).status).toBe(200);
    expect((await testApp.request('/limited')).status).toBe(200);
    expect((await testApp.request('/limited')).status).toBe(429);
    expect((await testApp.request('/fallback')).status).toBe(200);
  });
});
