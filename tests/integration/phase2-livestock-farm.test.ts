import { afterAll, describe, expect, it } from 'vitest';
import { createDbFromConnectionString } from '@ethio/database';
import { createApiApp } from '../../apps/api/src/app.js';

const DATABASE_URL =
  process.env.DATABASE_URL ?? 'postgresql://ethio:ethio_dev_password@localhost:5433/ethio_livestock_ai';

describe('ETHIO LIVESTOCK AI — Phase 2: Six Species, Lifecycle & Farm Management', () => {
  const db = createDbFromConnectionString(DATABASE_URL);
  const app = createApiApp({
    getDb: () => db,
    jwtSecret: 'phase2-integration-test-secret-32chars',
  });

  const suffix = crypto.randomUUID().slice(0, 8);
  let ownerToken = '';
  let otherToken = '';
  let farm1Id = '';
  let farm2Id = '';
  let cowId = '';
  let flockBatchId = '';
  let breedingId = '';

  afterAll(async () => {
    await db.destroy();
  });

  it('registers users and creates two farms for multi-farm workflows', async () => {
    const r1 = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `p2-owner-${suffix}@ethio.et`,
        password: 'Password123!',
        fullName: 'Phase 2 Farmer',
        role: 'farmer',
        preferredLanguage: 'en',
      }),
    });
    expect(r1.status).toBe(201);
    ownerToken = ((await r1.json()) as { token: string }).token;

    const r2 = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `p2-other-${suffix}@ethio.et`,
        password: 'Password123!',
        fullName: 'Other Farmer',
        role: 'farmer',
        preferredLanguage: 'en',
      }),
    });
    expect(r2.status).toBe(201);
    otherToken = ((await r2.json()) as { token: string }).token;

    const f1 = await app.request('/api/v1/farms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ name: 'Highland Dairy Farm', farmType: 'dairy', localityName: 'Asella' }),
    });
    expect(f1.status).toBe(201);
    farm1Id = ((await f1.json()) as { farm: { id: string } }).farm.id;

    const f2 = await app.request('/api/v1/farms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ name: 'Rift Aquaculture & Apiary', farmType: 'aquaculture', localityName: 'Hawassa' }),
    });
    expect(f2.status).toBe(201);
    farm2Id = ((await f2.json()) as { farm: { id: string } }).farm.id;
  });

  it('supports all six livestock species (cattle, goats, sheep, poultry, aquaculture, beekeeping)', async () => {
    // 1. Cattle individual
    const cowRes = await app.request('/api/v1/livestock/animals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({
        farmId: farm1Id,
        species: 'cattle',
        breedCode: 'CAT-ARS',
        tagNumber: `CAT-${suffix}`,
        name: 'Arsi Dairy 1',
        sex: 'female',
        weightKg: 340,
      }),
    });
    expect(cowRes.status).toBe(201);
    cowId = ((await cowRes.json()) as { animal: { id: string } }).animal.id;

    // 2. Goats individual
    const goatRes = await app.request('/api/v1/livestock/animals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({
        farmId: farm1Id,
        species: 'goats',
        breedCode: 'GOT-BOR',
        tagNumber: `GOT-${suffix}`,
        sex: 'female',
      }),
    });
    expect(goatRes.status).toBe(201);

    // 3. Sheep batch
    const sheepBatch = await app.request('/api/v1/livestock/batches', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({
        farmId: farm1Id,
        species: 'sheep',
        breedCode: 'SHP-MNZ',
        batchCode: `SHP-${suffix}`,
        name: 'Menz Flock A',
        initialCount: 40,
      }),
    });
    expect(sheepBatch.status).toBe(201);
    flockBatchId = ((await sheepBatch.json()) as { batch: { id: string } }).batch.id;

    // 4. Poultry batch + egg production
    const poultryBatch = await app.request('/api/v1/livestock/batches', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({
        farmId: farm1Id,
        species: 'poultry',
        breedCode: 'PLT-BOV',
        batchCode: `PLT-${suffix}`,
        name: 'Layer House 1',
        initialCount: 150,
      }),
    });
    expect(poultryBatch.status).toBe(201);

    const eggProd = await app.request('/api/v1/livestock/production', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({
        farmId: farm1Id,
        species: 'poultry',
        productType: 'eggs_count',
        quantity: 120,
        unit: 'eggs',
      }),
    });
    expect(eggProd.status).toBe(201);

    // 5. Aquaculture water quality event
    const aquaEvent = await app.request('/api/v1/livestock/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({
        farmId: farm2Id,
        species: 'aquaculture',
        eventType: 'aquaculture_water_quality',
        details: { waterTempC: 24.5, waterPh: 7.2, dissolvedOxygenMgL: 6.8 },
        notes: 'Pond 1 morning check',
      }),
    });
    expect(aquaEvent.status).toBe(201);

    // 6. Beekeeping hive inspection + honey production
    const beeEvent = await app.request('/api/v1/livestock/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({
        farmId: farm2Id,
        species: 'beekeeping',
        eventType: 'hive_inspection',
        details: { queenSeen: true, broodPattern: 'solid' },
        notes: 'Colony strong',
      }),
    });
    expect(beeEvent.status).toBe(201);
  });

  it('tracks breeding, offspring, mortality, transfers, ownership, and lifecycle timeline', async () => {
    const breedRes = await app.request('/api/v1/livestock/breeding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({
        farmId: farm1Id,
        species: 'cattle',
        motherAnimalId: cowId,
        method: 'artificial_insemination',
      }),
    });
    expect(breedRes.status).toBe(201);
    breedingId = ((await breedRes.json()) as { breedingRecord: { id: string } }).breedingRecord.id;

    const offspringRes = await app.request('/api/v1/livestock/offspring', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({
        breedingRecordId: breedingId,
        farmId: farm1Id,
        count: 1,
        survivalStatus: 'alive',
        birthWeightKg: 28,
      }),
    });
    expect(offspringRes.status).toBe(201);

    // Batch mortality decrements current_count from 40 -> 38
    const mortRes = await app.request('/api/v1/livestock/mortality', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({
        farmId: farm1Id,
        batchId: flockBatchId,
        species: 'sheep',
        count: 2,
        cause: 'Suspected pneumonia',
      }),
    });
    expect(mortRes.status).toBe(201);

    const batchesAfter = await app.request('/api/v1/livestock/batches', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const flock = ((await batchesAfter.json()) as { batches: Array<{ id: string; current_count: number }> }).batches.find(
      (b) => b.id === flockBatchId
    );
    expect(flock?.current_count).toBe(38);

    // Internal move of cow to farm2 updates farm_id and adds ownership record
    const transferRes = await app.request('/api/v1/livestock/transfers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({
        farmId: farm1Id,
        toFarmId: farm2Id,
        animalId: cowId,
        species: 'cattle',
        transferType: 'internal_move',
      }),
    });
    expect(transferRes.status).toBe(201);

    const timelineRes = await app.request(`/api/v1/livestock/animals/${cowId}/timeline`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(timelineRes.status).toBe(200);
    const tlJson = (await timelineRes.json()) as {
      animal: { farm_id: string };
      timeline: Array<{ kind: string }>;
    };
    expect(tlJson.animal.farm_id).toBe(farm2Id);
    expect(tlJson.timeline.some((t) => t.kind === 'breeding')).toBe(true);
    expect(tlJson.timeline.some((t) => t.kind === 'transfer')).toBe(true);
    expect(tlJson.timeline.some((t) => t.kind === 'ownership')).toBe(true);
  });

  it('manages farm workers, assets, feed, water, pastures, activities, documents, and enforces tenant isolation', async () => {
    const wRes = await app.request(`/api/v1/farms/${farm1Id}/workers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ fullName: 'Tadesse Bekele', roleTitle: 'Dairy Manager' }),
    });
    expect(wRes.status).toBe(201);

    const aRes = await app.request(`/api/v1/farms/${farm1Id}/assets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ assetType: 'equipment', name: 'Milking Machine', quantity: 2 }),
    });
    expect(aRes.status).toBe(201);

    const fRes = await app.request(`/api/v1/farms/${farm1Id}/feed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ feedName: 'Teff Straw', feedType: 'roughage', quantityKg: 500 }),
    });
    expect(fRes.status).toBe(201);

    const watRes = await app.request(`/api/v1/farms/${farm1Id}/water`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ name: 'Main Borehole', sourceType: 'borehole', capacityLiters: 10000 }),
    });
    expect(watRes.status).toBe(201);

    const pRes = await app.request(`/api/v1/farms/${farm1Id}/pastures`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ paddockName: 'North Paddock', areaHectares: 4.5 }),
    });
    expect(pRes.status).toBe(201);

    const sumRes = await app.request(`/api/v1/farms/${farm1Id}/summary`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(sumRes.status).toBe(200);
    const sumJson = (await sumRes.json()) as {
      summary: { workers: number; assets: number; totalFeedKg: number; waterResources: number; pastures: number };
    };
    expect(sumJson.summary.workers).toBe(1);
    expect(sumJson.summary.assets).toBe(1);
    expect(sumJson.summary.totalFeedKg).toBe(500);
    expect(sumJson.summary.waterResources).toBe(1);
    expect(sumJson.summary.pastures).toBe(1);

    // Cross-tenant isolation: other farmer gets 403 on farm1 resources
    const forbiddenWorkers = await app.request(`/api/v1/farms/${farm1Id}/workers`, {
      headers: { Authorization: `Bearer ${otherToken}` },
    });
    expect(forbiddenWorkers.status).toBe(403);
  });

  it('persists offline-queued animal registrations into PostgreSQL via /api/v1/sync/batch', async () => {
    const animalId = crypto.randomUUID();
    const opId = crypto.randomUUID();
    const idemKey = crypto.randomUUID();

    const syncRes = await app.request('/api/v1/sync/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({
        deviceId: 'offline-mobile-1',
        operations: [
          {
            id: opId,
            idempotencyKey: idemKey,
            entityType: 'animal',
            entityId: animalId,
            operationType: 'create',
            payload: {
              farmId: farm1Id,
              species: 'cattle',
              tagNumber: `SYNC-${suffix}`,
              name: 'Offline Synced Cow',
              sex: 'female',
            },
            createdAt: new Date().toISOString(),
          },
        ],
      }),
    });
    expect(syncRes.status).toBe(200);
    expect(((await syncRes.json()) as { applied: string[] }).applied).toEqual([opId]);

    const timelineRes = await app.request(`/api/v1/livestock/animals/${animalId}/timeline`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(timelineRes.status).toBe(200);
    expect(((await timelineRes.json()) as { animal: { name: string } }).animal.name).toBe('Offline Synced Cow');
  });
});
