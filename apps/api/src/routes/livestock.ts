import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { createAnimalSchema, createBatchSchema, createProductionSchema } from '@ethio/validation';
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

  const animal = await db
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
      metadata: body.metadata ?? {},
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return c.json({ animal }, 201);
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
      metadata: body.metadata ?? {},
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
