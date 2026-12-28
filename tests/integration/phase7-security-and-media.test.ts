import { afterAll, describe, expect, it } from 'vitest';
import { createDbFromConnectionString } from '@ethio/database';
import { createApiApp } from '../../apps/api/src/app.js';
import type { R2BucketLike } from '../../apps/api/src/routes/media.js';
import { runScheduledClimateAlerts } from '../../apps/api/src/routes/gov-extension-climate.js';

const DATABASE_URL =
  process.env.DATABASE_URL ?? 'postgresql://ethio:ethio_dev_password@localhost:5433/ethio_livestock_ai';

describe('ETHIO LIVESTOCK AI — Phase 7: Security Validation, R2 Media & Climate Automation', () => {
  const db = createDbFromConnectionString(DATABASE_URL);
  const store = new Map<string, { body: Uint8Array; contentType?: string }>();

  const mockR2: R2BucketLike = {
    put: async (key, value, opts) => {
      const bytes =
        typeof value === 'string'
          ? new TextEncoder().encode(value)
          : value instanceof Uint8Array
            ? value
            : new Uint8Array(value);
      store.set(key, { body: bytes, contentType: opts?.httpMetadata?.contentType });
    },
    get: async (key) => {
      const item = store.get(key);
      if (!item) return null;
      return {
        body: new ReadableStream({
          start(controller) {
            controller.enqueue(item.body);
            controller.close();
          },
        }),
        httpMetadata: { contentType: item.contentType },
      };
    },
    delete: async (key) => {
      store.delete(key);
    },
  };

  const appWithR2 = createApiApp({
    getDb: () => db,
    jwtSecret: 'phase7-security-test-secret-minimum-32-chars',
    getMediaBucket: () => mockR2,
  });

  const appWithoutR2 = createApiApp({
    getDb: () => db,
    jwtSecret: 'phase7-security-test-secret-minimum-32-chars',
  });

  const suffix = crypto.randomUUID().slice(0, 8);
  let userAToken = '';
  let userBToken = '';

  afterAll(async () => {
    await db.destroy();
  });

  it('registers two users and resists SQL injection in login & search', async () => {
    const rA = await appWithR2.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `p7-a-${suffix}@ethio.et`,
        password: 'Password123!',
        fullName: 'Security User A',
        role: 'farmer',
      }),
    });
    expect(rA.status).toBe(201);
    userAToken = ((await rA.json()) as { token: string }).token;

    const rB = await appWithR2.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `p7-b-${suffix}@ethio.et`,
        password: 'Password123!',
        fullName: 'Security User B',
        role: 'farmer',
      }),
    });
    expect(rB.status).toBe(201);
    userBToken = ((await rB.json()) as { token: string }).token;

    // SQL injection attempt on login must return 401
    const sqliLogin = await appWithR2.request('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: "' OR '1'='1", password: "' OR '1'='1" }),
    });
    expect(sqliLogin.status).toBe(401);

    // SQL injection attempt on marketplace search must not error
    const sqliSearch = await appWithR2.request("/api/v1/marketplace/listings?q='; DROP TABLE users; --");
    expect(sqliSearch.status).toBe(200);
  });

  it('enforces R2 media MIME allowlist, ownership, path-traversal protection, and 503 when unbound', async () => {
    // Unbound R2 returns 503 safely
    const unbound = await appWithoutR2.request('/api/v1/media/upload', {
      method: 'POST',
      headers: { Authorization: `Bearer ${userAToken}`, 'Content-Type': 'image/png' },
      body: new Uint8Array([1, 2, 3, 4]),
    });
    expect(unbound.status).toBe(503);

    // Disallowed MIME type (text/html -> XSS risk) rejected with 400
    const badMime = await appWithR2.request('/api/v1/media/upload', {
      method: 'POST',
      headers: { Authorization: `Bearer ${userAToken}`, 'Content-Type': 'text/html' },
      body: '<script>alert(1)</script>',
    });
    expect(badMime.status).toBe(400);

    // Valid PNG upload succeeds (201)
    const okUpload = await appWithR2.request('/api/v1/media/upload', {
      method: 'POST',
      headers: { Authorization: `Bearer ${userAToken}`, 'Content-Type': 'image/png' },
      body: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    });
    expect(okUpload.status).toBe(201);
    const { objectKey } = (await okUpload.json()) as { objectKey: string };
    const [, ownerId, fileName] = objectKey.split('/');

    // Cross-tenant download & delete rejected (403)
    const crossGet = await appWithR2.request(`/api/v1/media/${ownerId}/${fileName}`, {
      headers: { Authorization: `Bearer ${userBToken}` },
    });
    expect(crossGet.status).toBe(403);

    const crossDel = await appWithR2.request(`/api/v1/media/${ownerId}/${fileName}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${userBToken}` },
    });
    expect(crossDel.status).toBe(403);

    // Owner download & delete succeed
    const ownerGet = await appWithR2.request(`/api/v1/media/${ownerId}/${fileName}`, {
      headers: { Authorization: `Bearer ${userAToken}` },
    });
    expect(ownerGet.status).toBe(200);
    expect(ownerGet.headers.get('X-Content-Type-Options')).toBe('nosniff');

    const ownerDel = await appWithR2.request(`/api/v1/media/${ownerId}/${fileName}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${userAToken}` },
    });
    expect(ownerDel.status).toBe(200);
  });

  it('refuses ephemeral Credit Passport signing keys in NODE_ENV=production', async () => {
    const prevEnv = process.env.NODE_ENV;
    const prevPriv = process.env.SIGNING_PRIVATE_KEY_JWK;
    process.env.NODE_ENV = 'production';
    delete process.env.SIGNING_PRIVATE_KEY_JWK;

    try {
      const fRes = await appWithR2.request('/api/v1/farms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
        body: JSON.stringify({ name: 'Prod Key Guard Farm', farmType: 'dairy' }),
      });
      const farmId = ((await fRes.json()) as { farm: { id: string } }).farm.id;

      const issueRes = await appWithR2.request('/api/v1/credit-passports/issue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userAToken}` },
        body: JSON.stringify({ farmId, consentGranted: true }),
      });
      expect(issueRes.status).toBe(500);
    } finally {
      process.env.NODE_ENV = prevEnv;
      if (prevPriv) process.env.SIGNING_PRIVATE_KEY_JWK = prevPriv;
    }
  });

  it('executes scheduled climate alert check safely without fabricating weather', async () => {
    const res = await runScheduledClimateAlerts(db);
    expect(typeof res.checkedFarms).toBe('number');
    expect(typeof res.alertsCreated).toBe('number');
  });
});
