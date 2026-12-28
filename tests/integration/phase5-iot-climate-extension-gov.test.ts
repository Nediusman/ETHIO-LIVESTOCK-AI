import { afterAll, describe, expect, it } from 'vitest';
import { createDbFromConnectionString } from '@ethio/database';
import { createApiApp } from '../../apps/api/src/app.js';

const DATABASE_URL =
  process.env.DATABASE_URL ?? 'postgresql://ethio:ethio_dev_password@localhost:5433/ethio_livestock_ai';

describe('ETHIO LIVESTOCK AI — Phase 5: IoT, Climate, Extension & Government Analytics', () => {
  const db = createDbFromConnectionString(DATABASE_URL);
  const app = createApiApp({
    getDb: () => db,
    jwtSecret: 'phase5-integration-test-secret-32chars',
  });

  const suffix = crypto.randomUUID().slice(0, 8);
  let farmerToken = '';
  let extToken = '';
  let govToken = '';
  let farmId = '';
  let deviceId = '';
  let deviceKey = '';

  afterAll(async () => {
    await db.destroy();
  });

  it('registers farmer, extension worker, and woreda admin', async () => {
    const fRes = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `p5-farmer-${suffix}@ethio.et`,
        password: 'Password123!',
        fullName: 'Phase 5 Farmer',
        role: 'farmer',
        preferredLanguage: 'en',
      }),
    });
    expect(fRes.status).toBe(201);
    farmerToken = ((await fRes.json()) as { token: string }).token;

    const eRes = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `p5-ext-${suffix}@ethio.et`,
        password: 'Password123!',
        fullName: 'Phase 5 Extension Worker',
        role: 'extension_worker',
        preferredLanguage: 'om',
      }),
    });
    expect(eRes.status).toBe(201);
    extToken = ((await eRes.json()) as { token: string }).token;

    const gRes = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `p5-gov-${suffix}@ethio.et`,
        password: 'Password123!',
        fullName: 'Woreda Admin',
        role: 'woreda_admin',
        preferredLanguage: 'am',
      }),
    });
    expect(gRes.status).toBe(201);
    govToken = ((await gRes.json()) as { token: string }).token;

    const farmRes = await app.request('/api/v1/farms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${farmerToken}` },
      body: JSON.stringify({ name: 'Rift Aquaculture Farm', farmType: 'aquaculture' }),
    });
    expect(farmRes.status).toBe(201);
    farmId = ((await farmRes.json()) as { farm: { id: string } }).farm.id;
  });

  it('enforces IoT device auth, replay protection, threshold alerts, key rotation, and revocation', async () => {
    const devRes = await app.request('/api/v1/iot/devices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${farmerToken}` },
      body: JSON.stringify({ farmId, name: 'Pond 1 Sensor', deviceCode: `IOT-${suffix}` }),
    });
    expect(devRes.status).toBe(201);
    const devJson = (await devRes.json()) as { device: { id: string }; apiKeyOnce: string };
    deviceId = devJson.device.id;
    deviceKey = devJson.apiKeyOnce;

    // Add threshold rule: water_temperature max 28
    const ruleRes = await app.request('/api/v1/iot/thresholds', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${farmerToken}` },
      body: JSON.stringify({ deviceId, sensorType: 'water_temperature', maxValue: 28, severity: 'critical' }),
    });
    expect(ruleRes.status).toBe(201);

    // Unauthenticated reading rejected (401)
    const unauth = await app.request('/api/v1/iot/readings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceId, sensorType: 'water_temperature', value: 25, unit: 'C' }),
    });
    expect(unauth.status).toBe(401);

    // Stale replay timestamp (>24h old) rejected (400)
    const stale = await app.request('/api/v1/iot/readings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-device-api-key': deviceKey },
      body: JSON.stringify({
        deviceId,
        sensorType: 'water_temperature',
        value: 25,
        unit: 'C',
        recordedAt: new Date(Date.now() - 48 * 3600 * 1000).toISOString(),
      }),
    });
    expect(stale.status).toBe(400);

    // Valid reading exceeding threshold triggers alert + notification
    const nowIso = new Date().toISOString();
    const breach = await app.request('/api/v1/iot/readings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-device-api-key': deviceKey },
      body: JSON.stringify({ deviceId, sensorType: 'water_temperature', value: 31.5, unit: 'C', recordedAt: nowIso }),
    });
    expect(breach.status).toBe(201);
    const breachJson = (await breach.json()) as { alertsTriggered: Array<{ id: string }> };
    expect(breachJson.alertsTriggered.length).toBe(1);

    // Duplicate reading at exact same timestamp is deduplicated (200)
    const dup = await app.request('/api/v1/iot/readings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-device-api-key': deviceKey },
      body: JSON.stringify({ deviceId, sensorType: 'water_temperature', value: 31.5, unit: 'C', recordedAt: nowIso }),
    });
    expect(dup.status).toBe(200);
    expect(((await dup.json()) as { deduplicated?: boolean }).deduplicated).toBe(true);

    // Acknowledge alert
    const ack = await app.request(`/api/v1/iot/alerts/${breachJson.alertsTriggered[0].id}/acknowledge`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${farmerToken}` },
    });
    expect(ack.status).toBe(200);

    // Rotate key -> old key rejected (401), new key accepted, then revoke -> rejected (403)
    const rotRes = await app.request(`/api/v1/iot/devices/${deviceId}/rotate-key`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${farmerToken}` },
    });
    expect(rotRes.status).toBe(200);
    const newKey = ((await rotRes.json()) as { apiKeyOnce: string }).apiKeyOnce;

    const oldKeyRejected = await app.request('/api/v1/iot/readings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-device-api-key': deviceKey },
      body: JSON.stringify({ deviceId, sensorType: 'water_temperature', value: 24, unit: 'C' }),
    });
    expect(oldKeyRejected.status).toBe(401);

    await app.request(`/api/v1/iot/devices/${deviceId}/revoke`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${farmerToken}` },
    });
    const revokedRejected = await app.request('/api/v1/iot/readings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-device-api-key': newKey },
      body: JSON.stringify({ deviceId, sensorType: 'water_temperature', value: 24, unit: 'C' }),
    });
    expect(revokedRejected.status).toBe(403);
  });

  it('provides farm climate insights and handles extension worker & government analytics boundaries', async () => {
    const insRes = await app.request('/api/v1/climate/insights', {
      headers: { Authorization: `Bearer ${farmerToken}` },
    });
    expect(insRes.status).toBe(200);
    expect(((await insRes.json()) as { insights: unknown[] }).insights.length).toBeGreaterThan(0);

    // Extension worker registers, gets verified by Woreda Admin, logs visit, training, and district report
    const ewRes = await app.request('/api/v1/extension/workers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${extToken}` },
      body: JSON.stringify({ organization: 'Oromia Bureau of Agriculture' }),
    });
    expect(ewRes.status).toBe(201);
    const ewId = ((await ewRes.json()) as { worker: { id: string } }).worker.id;

    const verifyEw = await app.request(`/api/v1/extension/workers/${ewId}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${govToken}` },
      body: JSON.stringify({ status: 'verified' }),
    });
    expect(verifyEw.status).toBe(200);

    const visitRes = await app.request('/api/v1/extension/visits', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${extToken}` },
      body: JSON.stringify({
        farmId,
        purpose: 'Water quality & feed review',
        observations: 'Pond oxygen normal',
        latitude: 7.05,
        longitude: 38.47,
        gpsAccuracyMeters: 12,
      }),
    });
    expect(visitRes.status).toBe(201);

    const trainRes = await app.request('/api/v1/extension/trainings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${extToken}` },
      body: JSON.stringify({ farmId, topic: 'Silage Preparation', attendeeCount: 15 }),
    });
    expect(trainRes.status).toBe(201);

    // Farmer cannot access government analytics or export (403)
    const farmerGov = await app.request('/api/v1/admin/analytics', {
      headers: { Authorization: `Bearer ${farmerToken}` },
    });
    expect(farmerGov.status).toBe(403);

    // Woreda Admin can access government analytics & audited CSV export
    const govAnalytics = await app.request('/api/v1/admin/analytics', {
      headers: { Authorization: `Bearer ${govToken}` },
    });
    expect(govAnalytics.status).toBe(200);
    expect(((await govAnalytics.json()) as { privacyThreshold: number }).privacyThreshold).toBe(5);

    const govExport = await app.request('/api/v1/admin/reports/export.csv', {
      headers: { Authorization: `Bearer ${govToken}` },
    });
    expect(govExport.status).toBe(200);
    expect(await govExport.text()).toContain('total_farms');
  });
});
