import { afterAll, describe, expect, it } from 'vitest';
import { createDbFromConnectionString } from '@ethio/database';
import { createApiApp } from '../../apps/api/src/app.js';

const DATABASE_URL =
  process.env.DATABASE_URL ?? 'postgresql://ethio:ethio_dev_password@localhost:5433/ethio_livestock_ai';

describe('ETHIO LIVESTOCK AI — Phase 3: Veterinary, AI & Offline Conflicts', () => {
  const db = createDbFromConnectionString(DATABASE_URL);
  const app = createApiApp({
    getDb: () => db,
    jwtSecret: 'phase3-integration-test-secret-32chars',
  });

  const suffix = crypto.randomUUID().slice(0, 8);
  let farmerToken = '';
  let vetToken = '';
  let adminToken = '';
  let vetUserId = '';
  let vetProfileId = '';
  let farmId = '';
  let animalId = '';
  let reportId = '';

  afterAll(async () => {
    await db.destroy();
  });

  it('registers farmer, veterinarian, and regional admin, and enforces admin-only vet credential approval', async () => {
    const fRes = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `p3-farmer-${suffix}@ethio.et`,
        password: 'Password123!',
        fullName: 'Phase 3 Farmer',
        role: 'farmer',
        preferredLanguage: 'am',
      }),
    });
    expect(fRes.status).toBe(201);
    farmerToken = ((await fRes.json()) as { token: string }).token;

    const vRes = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `p3-vet-${suffix}@ethio.et`,
        password: 'Password123!',
        fullName: 'Dr. Dawit Vet',
        role: 'veterinarian',
        preferredLanguage: 'en',
      }),
    });
    expect(vRes.status).toBe(201);
    const vJson = (await vRes.json()) as { token: string; user: { id: string } };
    vetToken = vJson.token;
    vetUserId = vJson.user.id;

    const aRes = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `p3-admin-${suffix}@ethio.et`,
        password: 'Password123!',
        fullName: 'Regional Admin',
        role: 'regional_admin',
        preferredLanguage: 'en',
      }),
    });
    expect(aRes.status).toBe(201);
    adminToken = ((await aRes.json()) as { token: string }).token;

    // Vet registers credentials
    const profRes = await app.request('/api/v1/veterinary/profiles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${vetToken}` },
      body: JSON.stringify({ licenseNumber: `ET-VET-${suffix}`, specialization: 'Bovine Medicine' }),
    });
    expect(profRes.status).toBe(201);
    vetProfileId = ((await profRes.json()) as { profile: { id: string } }).profile.id;

    // Farmer cannot approve vet credentials (403)
    const farmerVerify = await app.request(`/api/v1/veterinary/profiles/${vetProfileId}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${farmerToken}` },
      body: JSON.stringify({ status: 'verified' }),
    });
    expect(farmerVerify.status).toBe(403);

    // Admin approves vet credentials (200)
    const adminVerify = await app.request(`/api/v1/veterinary/profiles/${vetProfileId}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'verified' }),
    });
    expect(adminVerify.status).toBe(200);
    expect(((await adminVerify.json()) as { profile: { verification_status: string } }).profile.verification_status).toBe('verified');
  });

  it('completes consultation -> diagnosis -> treatment/prescription -> appointment conflict check', async () => {
    const farmRes = await app.request('/api/v1/farms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${farmerToken}` },
      body: JSON.stringify({ name: 'Arsi Vet Test Farm', farmType: 'dairy' }),
    });
    farmId = ((await farmRes.json()) as { farm: { id: string } }).farm.id;

    const anRes = await app.request('/api/v1/livestock/animals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${farmerToken}` },
      body: JSON.stringify({
        farmId,
        species: 'cattle',
        tagNumber: `P3-${suffix}`,
        name: 'Boran Cow 3',
        sex: 'female',
      }),
    });
    animalId = ((await anRes.json()) as { animal: { id: string } }).animal.id;

    const concernRes = await app.request('/api/v1/veterinary/concerns', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${farmerToken}` },
      body: JSON.stringify({
        farmId,
        animalId,
        symptoms: ['nasal discharge', 'fever'],
        severity: 'high',
      }),
    });
    expect(concernRes.status).toBe(201);
    reportId = ((await concernRes.json()) as { report: { id: string } }).report.id;

    const diagRes = await app.request('/api/v1/veterinary/diagnose', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${vetToken}` },
      body: JSON.stringify({
        diseaseReportId: reportId,
        diagnosis: 'Bovine Pasteurellosis (suspected)',
        statusLevel: 'vet_assessed',
        treatmentPlan: 'Antibiotic course + isolation',
        medications: [{ name: 'Penicillin-Streptomycin', dosage: '15ml IM', durationDays: 5 }],
      }),
    });
    expect(diagRes.status).toBe(200);
    const diagJson = (await diagRes.json()) as { treatment: { id: string } };
    expect(diagJson.treatment.id).toBeTruthy();

    // Appointments: book slot -> overlapping slot rejected (409)
    const slot = new Date(Date.now() + 86_400_000).toISOString();
    const appt1 = await app.request('/api/v1/veterinary/appointments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${farmerToken}` },
      body: JSON.stringify({
        farmId,
        veterinarianId: vetUserId,
        animalId,
        scheduledAt: slot,
        durationMinutes: 30,
        reason: 'Follow-up check',
      }),
    });
    expect(appt1.status).toBe(201);

    const apptOverlap = await app.request('/api/v1/veterinary/appointments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${farmerToken}` },
      body: JSON.stringify({
        farmId,
        veterinarianId: vetUserId,
        scheduledAt: slot,
        durationMinutes: 30,
        reason: 'Conflicting booking',
      }),
    });
    expect(apptOverlap.status).toBe(409);

    const dashRes = await app.request('/api/v1/veterinary/dashboard', {
      headers: { Authorization: `Bearer ${vetToken}` },
    });
    expect(dashRes.status).toBe(200);
    const dashJson = (await dashRes.json()) as { dashboard: { activeTreatments: number } };
    expect(dashJson.dashboard.activeTreatments).toBeGreaterThanOrEqual(1);
  });

  it('persists AI interactions, recommendations, disease risk, and insufficient-data financial forecast', async () => {
    const askRes = await app.request('/api/v1/ai/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${farmerToken}` },
      body: JSON.stringify({ question: 'How should I manage dairy feed?', language: 'am', species: 'cattle' }),
    });
    expect(askRes.status).toBe(200);
    const askJson = (await askRes.json()) as { disclaimer: string };
    expect(askJson.disclaimer.length).toBeGreaterThan(10);

    const histRes = await app.request('/api/v1/ai/history', {
      headers: { Authorization: `Bearer ${farmerToken}` },
    });
    expect(histRes.status).toBe(200);
    expect(((await histRes.json()) as { interactions: unknown[] }).interactions.length).toBe(1);

    const recRes = await app.request('/api/v1/ai/recommendations', {
      headers: { Authorization: `Bearer ${farmerToken}` },
    });
    expect(recRes.status).toBe(200);
    expect(((await recRes.json()) as { recommendations: unknown[] }).recommendations.length).toBeGreaterThan(0);

    const riskRes = await app.request('/api/v1/ai/disease-risk', {
      headers: { Authorization: `Bearer ${farmerToken}` },
    });
    expect(riskRes.status).toBe(200);
    expect(((await riskRes.json()) as { assessment: { riskLevel: string } }).assessment.riskLevel).toBeDefined();

    const revForecast = await app.request('/api/v1/ai/forecast?productType=revenue', {
      headers: { Authorization: `Bearer ${farmerToken}` },
    });
    expect(revForecast.status).toBe(200);
    expect(((await revForecast.json()) as { forecast: { sufficientData: boolean } }).forecast.sufficientData).toBe(false);
  });

  it('detects version conflicts during offline sync, logs them, and allows resolution', async () => {
    const conflictOpId = crypto.randomUUID();
    const syncRes = await app.request('/api/v1/sync/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${farmerToken}` },
      body: JSON.stringify({
        deviceId: 'device-conflict-1',
        operations: [
          {
            id: conflictOpId,
            idempotencyKey: crypto.randomUUID(),
            entityType: 'animal',
            entityId: animalId,
            operationType: 'update',
            payload: { weightKg: 410 },
            createdAt: new Date().toISOString(),
            expectedVersion: 99, // Mismatch against server v1
          },
        ],
      }),
    });
    expect(syncRes.status).toBe(200);
    const syncJson = (await syncRes.json()) as { conflicts: Array<{ operationId: string }> };
    expect(syncJson.conflicts.length).toBe(1);

    const listConflicts = await app.request('/api/v1/sync/conflicts', {
      headers: { Authorization: `Bearer ${farmerToken}` },
    });
    expect(listConflicts.status).toBe(200);
    const conflicts = ((await listConflicts.json()) as { conflicts: Array<{ id: string; status: string }> }).conflicts;
    expect(conflicts.length).toBeGreaterThanOrEqual(1);

    const resolveRes = await app.request(`/api/v1/sync/conflicts/${conflicts[0].id}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${farmerToken}` },
      body: JSON.stringify({ resolution: 'resolved_server' }),
    });
    expect(resolveRes.status).toBe(200);
    expect(((await resolveRes.json()) as { conflict: { status: string } }).conflict.status).toBe('resolved_server');

    const historyRes = await app.request('/api/v1/sync/history', {
      headers: { Authorization: `Bearer ${farmerToken}` },
    });
    expect(historyRes.status).toBe(200);
    expect(((await historyRes.json()) as { logs: unknown[] }).logs.length).toBeGreaterThanOrEqual(1);
  });
});
