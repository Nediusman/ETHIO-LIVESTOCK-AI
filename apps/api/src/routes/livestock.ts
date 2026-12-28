import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import {
  createAnimalEventSchema,
  createAnimalSchema,
  createBatchSchema,
  createBreedingSchema,
  createMortalitySchema,
  createOffspringSchema,
  createProductionSchema,
  createTransferSchema,
} from '@ethio/validation';
import { toMinorUnits } from '@ethio/shared';
import { authMiddleware, type AppEnv } from '../middleware/auth.js';

export const livestockRoutes = new Hono<AppEnv>();

livestockRoutes.use('*', authMiddleware);

livestockRoutes.get('/animals', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const species = c.req.query('species');
  const farmId = c.req.query('farmId');

  const animals = await db
    .selectFrom('animals')
    .selectAll()
    .where('owner_id', '=', user.sub)
    .where('deleted_at', 'is', null)
    .$if(Boolean(species), (qb) => qb.where('species_code', '=', species!))
    .$if(Boolean(farmId), (qb) => qb.where('farm_id', '=', farmId!))
    .orderBy('created_at', 'desc')
    .execute();

  return c.json({ animals });
});

livestockRoutes.post('/animals', zValidator('json', createAnimalSchema), async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = c.req.valid('json');

  const farm = await db
    .selectFrom('farms')
    .select(['id', 'owner_id'])
    .where('id', '=', body.farmId)
    .executeTakeFirst();

  if (!farm) return c.json({ error: 'Farm not found' }, 404);
  if (farm.owner_id !== user.sub) return c.json({ error: 'Forbidden: farm belongs to another user' }, 403);

  const qrCode = `ETHIO-${body.species.toUpperCase().slice(0, 3)}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

  const animal = await db.transaction().execute(async (trx) => {
    const created = await trx
      .insertInto('animals')
      .values({
        farm_id: body.farmId,
        owner_id: user.sub,
        species_code: body.species,
        breed_code: body.breedCode ?? null,
        tag_number: body.tagNumber,
        qr_code: qrCode,
        name: body.name ?? null,
        sex: body.sex,
        date_of_birth: body.dateOfBirth ? new Date(body.dateOfBirth) : null,
        estimated_age_months: body.estimatedAgeMonths ?? null,
        weight_kg: body.weightKg ?? null,
        color: body.color ?? null,
        status: 'active',
        acquisition_type: body.acquisitionType,
        metadata: JSON.stringify(body.metadata ?? {}) as unknown as Record<string, unknown>,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    await trx
      .insertInto('livestock_ownership_records')
      .values({
        animal_id: created.id,
        farm_id: body.farmId,
        owner_id: user.sub,
        acquisition_type: body.acquisitionType,
        notes: 'Initial registration',
      })
      .execute();

    return created;
  });

  return c.json({ animal }, 201);
});

livestockRoutes.get('/animals/:id/timeline', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const animalId = c.req.param('id');

  const animal = await db
    .selectFrom('animals')
    .selectAll()
    .where('id', '=', animalId)
    .where('deleted_at', 'is', null)
    .executeTakeFirst();

  if (!animal) return c.json({ error: 'Animal not found' }, 404);
  if (animal.owner_id !== user.sub) return c.json({ error: 'Forbidden' }, 403);

  const [events, production, breeding, mortality, transfers, ownership, vaccinations, health] =
    await Promise.all([
      db.selectFrom('animal_events').selectAll().where('animal_id', '=', animalId).execute(),
      db.selectFrom('production_records').selectAll().where('animal_id', '=', animalId).execute(),
      db
        .selectFrom('breeding_records')
        .selectAll()
        .where((eb) => eb.or([eb('mother_animal_id', '=', animalId), eb('father_animal_id', '=', animalId)]))
        .execute(),
      db.selectFrom('mortality_records').selectAll().where('animal_id', '=', animalId).execute(),
      db.selectFrom('livestock_transfers').selectAll().where('animal_id', '=', animalId).execute(),
      db.selectFrom('livestock_ownership_records').selectAll().where('animal_id', '=', animalId).execute(),
      db.selectFrom('vaccinations').selectAll().where('animal_id', '=', animalId).execute(),
      db.selectFrom('disease_reports').selectAll().where('animal_id', '=', animalId).execute(),
    ]);

  const timeline = [
    ...events.map((e) => ({ kind: 'event', id: e.id, date: e.event_date, title: e.event_type, data: e })),
    ...production.map((p) => ({
      kind: 'production',
      id: p.id,
      date: p.recorded_at,
      title: `${p.product_type}: ${p.quantity} ${p.unit}`,
      data: p,
    })),
    ...breeding.map((b) => ({ kind: 'breeding', id: b.id, date: b.breeding_date, title: `Breeding (${b.method})`, data: b })),
    ...mortality.map((m) => ({ kind: 'mortality', id: m.id, date: m.occurred_at, title: `Mortality: ${m.cause}`, data: m })),
    ...transfers.map((t) => ({ kind: 'transfer', id: t.id, date: t.occurred_at, title: `Transfer (${t.transfer_type})`, data: t })),
    ...ownership.map((o) => ({ kind: 'ownership', id: o.id, date: o.effective_from, title: `Ownership (${o.acquisition_type})`, data: o })),
    ...vaccinations.map((v) => ({ kind: 'vaccination', id: v.id, date: v.administered_at, title: `Vaccine: ${v.vaccine_name}`, data: v })),
    ...health.map((h) => ({ kind: 'health', id: h.id, date: h.created_at, title: `Health (${h.severity})`, data: h })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return c.json({ animal, timeline });
});

livestockRoutes.get('/batches', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const batches = await db
    .selectFrom('animal_batches')
    .selectAll()
    .where('owner_id', '=', user.sub)
    .orderBy('created_at', 'desc')
    .execute();
  return c.json({ batches });
});

livestockRoutes.post('/batches', zValidator('json', createBatchSchema), async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = c.req.valid('json');

  const farm = await db.selectFrom('farms').select(['id', 'owner_id']).where('id', '=', body.farmId).executeTakeFirst();
  if (!farm) return c.json({ error: 'Farm not found' }, 404);
  if (farm.owner_id !== user.sub) return c.json({ error: 'Forbidden' }, 403);

  const batch = await db
    .insertInto('animal_batches')
    .values({
      farm_id: body.farmId,
      owner_id: user.sub,
      species_code: body.species,
      breed_code: body.breedCode ?? null,
      batch_code: body.batchCode,
      name: body.name,
      initial_count: body.initialCount,
      current_count: body.initialCount,
      purpose: body.purpose ?? null,
      metadata: JSON.stringify(body.metadata ?? {}) as unknown as Record<string, unknown>,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return c.json({ batch }, 201);
});

livestockRoutes.get('/production', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const records = await db
    .selectFrom('production_records')
    .selectAll()
    .where('owner_id', '=', user.sub)
    .orderBy('recorded_at', 'desc')
    .limit(200)
    .execute();
  return c.json({ records });
});

livestockRoutes.post('/production', zValidator('json', createProductionSchema), async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = c.req.valid('json');

  const farm = await db.selectFrom('farms').select(['id', 'owner_id']).where('id', '=', body.farmId).executeTakeFirst();
  if (!farm) return c.json({ error: 'Farm not found' }, 404);
  if (farm.owner_id !== user.sub) return c.json({ error: 'Forbidden' }, 403);

  const record = await db
    .insertInto('production_records')
    .values({
      farm_id: body.farmId,
      owner_id: user.sub,
      animal_id: body.animalId ?? null,
      batch_id: body.batchId ?? null,
      species_code: body.species,
      product_type: body.productType,
      quantity: body.quantity,
      unit: body.unit,
      recorded_at: body.recordedAt ? new Date(body.recordedAt) : new Date(),
      notes: body.notes ?? null,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return c.json({ record }, 201);
});

// Phase 2: Animal Events (Feeding, Weight, Aquaculture Water Quality, Hive Inspections, Parasite Control)
livestockRoutes.get('/events', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const species = c.req.query('species');
  const events = await db
    .selectFrom('animal_events')
    .selectAll()
    .where('owner_id', '=', user.sub)
    .$if(Boolean(species), (qb) => qb.where('species_code', '=', species!))
    .orderBy('event_date', 'desc')
    .limit(200)
    .execute();
  return c.json({ events });
});

livestockRoutes.post('/events', zValidator('json', createAnimalEventSchema), async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = c.req.valid('json');

  const farm = await db.selectFrom('farms').select(['id', 'owner_id']).where('id', '=', body.farmId).executeTakeFirst();
  if (!farm) return c.json({ error: 'Farm not found' }, 404);
  if (farm.owner_id !== user.sub) return c.json({ error: 'Forbidden' }, 403);

  const event = await db
    .insertInto('animal_events')
    .values({
      farm_id: body.farmId,
      owner_id: user.sub,
      animal_id: body.animalId ?? null,
      batch_id: body.batchId ?? null,
      species_code: body.species,
      event_type: body.eventType,
      event_date: body.eventDate ? new Date(body.eventDate) : new Date(),
      details: JSON.stringify(body.details ?? {}) as unknown as Record<string, unknown>,
      notes: body.notes ?? null,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return c.json({ event }, 201);
});

// Phase 2: Breeding & Offspring
livestockRoutes.get('/breeding', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const records = await db
    .selectFrom('breeding_records')
    .selectAll()
    .where('owner_id', '=', user.sub)
    .orderBy('breeding_date', 'desc')
    .execute();
  return c.json({ breedingRecords: records });
});

livestockRoutes.post('/breeding', zValidator('json', createBreedingSchema), async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = c.req.valid('json');

  const farm = await db.selectFrom('farms').select(['id', 'owner_id']).where('id', '=', body.farmId).executeTakeFirst();
  if (!farm) return c.json({ error: 'Farm not found' }, 404);
  if (farm.owner_id !== user.sub) return c.json({ error: 'Forbidden' }, 403);

  const record = await db
    .insertInto('breeding_records')
    .values({
      farm_id: body.farmId,
      owner_id: user.sub,
      species_code: body.species,
      mother_animal_id: body.motherAnimalId ?? null,
      father_animal_id: body.fatherAnimalId ?? null,
      batch_id: body.batchId ?? null,
      method: body.method,
      breeding_date: body.breedingDate ? new Date(body.breedingDate) : new Date(),
      expected_birth_date: body.expectedBirthDate ? new Date(body.expectedBirthDate) : null,
      status: body.status,
      notes: body.notes ?? null,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return c.json({ breedingRecord: record }, 201);
});

livestockRoutes.get('/offspring', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const records = await db
    .selectFrom('offspring_records')
    .selectAll()
    .where('owner_id', '=', user.sub)
    .orderBy('birth_date', 'desc')
    .execute();
  return c.json({ offspringRecords: records });
});

livestockRoutes.post('/offspring', zValidator('json', createOffspringSchema), async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = c.req.valid('json');

  const breeding = await db
    .selectFrom('breeding_records')
    .select(['id', 'owner_id', 'farm_id'])
    .where('id', '=', body.breedingRecordId)
    .executeTakeFirst();

  if (!breeding) return c.json({ error: 'Breeding record not found' }, 404);
  if (breeding.owner_id !== user.sub || breeding.farm_id !== body.farmId) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  const record = await db.transaction().execute(async (trx) => {
    const created = await trx
      .insertInto('offspring_records')
      .values({
        breeding_record_id: body.breedingRecordId,
        farm_id: body.farmId,
        owner_id: user.sub,
        offspring_animal_id: body.offspringAnimalId ?? null,
        birth_date: body.birthDate ? new Date(body.birthDate) : new Date(),
        count: body.count,
        survival_status: body.survivalStatus,
        birth_weight_kg: body.birthWeightKg ?? null,
        notes: body.notes ?? null,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    await trx
      .updateTable('breeding_records')
      .set({ status: 'delivered' })
      .where('id', '=', body.breedingRecordId)
      .execute();

    return created;
  });

  return c.json({ offspringRecord: record }, 201);
});

// Phase 2: Mortality (transactional status/count update)
livestockRoutes.get('/mortality', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const records = await db
    .selectFrom('mortality_records')
    .selectAll()
    .where('owner_id', '=', user.sub)
    .orderBy('occurred_at', 'desc')
    .execute();
  return c.json({ mortalityRecords: records });
});

livestockRoutes.post('/mortality', zValidator('json', createMortalitySchema), async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = c.req.valid('json');

  const farm = await db.selectFrom('farms').select(['id', 'owner_id']).where('id', '=', body.farmId).executeTakeFirst();
  if (!farm) return c.json({ error: 'Farm not found' }, 404);
  if (farm.owner_id !== user.sub) return c.json({ error: 'Forbidden' }, 403);

  const record = await db.transaction().execute(async (trx) => {
    const created = await trx
      .insertInto('mortality_records')
      .values({
        farm_id: body.farmId,
        owner_id: user.sub,
        animal_id: body.animalId ?? null,
        batch_id: body.batchId ?? null,
        species_code: body.species,
        count: body.count,
        cause: body.cause,
        occurred_at: body.occurredAt ? new Date(body.occurredAt) : new Date(),
        notes: body.notes ?? null,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    if (body.animalId) {
      await trx
        .updateTable('animals')
        .set({ status: 'deceased', updated_at: new Date() })
        .where('id', '=', body.animalId)
        .where('owner_id', '=', user.sub)
        .execute();
    }
    if (body.batchId) {
      const batch = await trx
        .selectFrom('animal_batches')
        .select(['id', 'current_count'])
        .where('id', '=', body.batchId)
        .where('owner_id', '=', user.sub)
        .executeTakeFirst();
      if (batch) {
        await trx
          .updateTable('animal_batches')
          .set({ current_count: Math.max(0, batch.current_count - body.count), updated_at: new Date() })
          .where('id', '=', batch.id)
          .execute();
      }
    }
    return created;
  });

  return c.json({ mortalityRecord: record }, 201);
});

// Phase 2: Transfers & Ownership History
livestockRoutes.get('/transfers', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const transfers = await db
    .selectFrom('livestock_transfers')
    .selectAll()
    .where('owner_id', '=', user.sub)
    .orderBy('occurred_at', 'desc')
    .execute();
  return c.json({ transfers });
});

livestockRoutes.post('/transfers', zValidator('json', createTransferSchema), async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = c.req.valid('json');

  const farm = await db.selectFrom('farms').select(['id', 'owner_id']).where('id', '=', body.farmId).executeTakeFirst();
  if (!farm) return c.json({ error: 'Farm not found' }, 404);
  if (farm.owner_id !== user.sub) return c.json({ error: 'Forbidden' }, 403);

  if (body.toFarmId) {
    const targetFarm = await db.selectFrom('farms').select(['id', 'owner_id']).where('id', '=', body.toFarmId).executeTakeFirst();
    if (!targetFarm || targetFarm.owner_id !== user.sub) {
      return c.json({ error: 'Forbidden: destination farm not owned by user' }, 403);
    }
  }

  const transfer = await db.transaction().execute(async (trx) => {
    const created = await trx
      .insertInto('livestock_transfers')
      .values({
        farm_id: body.farmId,
        to_farm_id: body.toFarmId ?? null,
        owner_id: user.sub,
        animal_id: body.animalId ?? null,
        batch_id: body.batchId ?? null,
        species_code: body.species,
        transfer_type: body.transferType,
        count: body.count,
        counterparty_name: body.counterpartyName ?? null,
        price_minor: body.priceEtb !== undefined ? toMinorUnits(body.priceEtb) : null,
        occurred_at: body.occurredAt ? new Date(body.occurredAt) : new Date(),
        notes: body.notes ?? null,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    if (body.animalId) {
      if (body.transferType === 'internal_move' && body.toFarmId) {
        await trx
          .updateTable('animals')
          .set({ farm_id: body.toFarmId, updated_at: new Date() })
          .where('id', '=', body.animalId)
          .where('owner_id', '=', user.sub)
          .execute();
        await trx
          .insertInto('livestock_ownership_records')
          .values({
            animal_id: body.animalId,
            farm_id: body.toFarmId,
            owner_id: user.sub,
            acquisition_type: 'internal_move',
            notes: body.notes ?? 'Moved between farms',
          })
          .execute();
      } else if (body.transferType === 'sale' || body.transferType === 'disposal' || body.transferType === 'gift') {
        await trx
          .updateTable('animals')
          .set({ status: body.transferType === 'sale' ? 'sold' : 'transferred', updated_at: new Date() })
          .where('id', '=', body.animalId)
          .where('owner_id', '=', user.sub)
          .execute();
      }
    }

    return created;
  });

  return c.json({ transfer }, 201);
});

livestockRoutes.get('/ownership/:animalId', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const records = await db
    .selectFrom('livestock_ownership_records')
    .selectAll()
    .where('animal_id', '=', c.req.param('animalId'))
    .where('owner_id', '=', user.sub)
    .orderBy('effective_from', 'desc')
    .execute();
  return c.json({ ownershipRecords: records });
});
