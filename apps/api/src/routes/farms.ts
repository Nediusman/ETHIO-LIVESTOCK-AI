import { Hono } from 'hono';
import type { Kysely } from 'kysely';
import type { Database } from '@ethio/database';
import { zValidator } from '@hono/zod-validator';
import {
  createFarmActivitySchema,
  createFarmAssetSchema,
  createFarmDocumentSchema,
  createFarmSchema,
  createFarmWorkerSchema,
  createFeedInventorySchema,
  createPastureRecordSchema,
  createWaterResourceSchema,
} from '@ethio/validation';
import { toMinorUnits } from '@ethio/shared';
import { authMiddleware, type AppEnv } from '../middleware/auth.js';

export const farmRoutes = new Hono<AppEnv>();

farmRoutes.use('*', authMiddleware);

async function requireOwnedFarm(db: Kysely<Database>, farmId: string, userId: string, isAdmin = false) {
  const farm = await db
    .selectFrom('farms')
    .selectAll()
    .where('id', '=', farmId)
    .where('deleted_at', 'is', null)
    .executeTakeFirst();

  if (!farm) return { status: 404 as const, error: 'Farm not found' };
  if (farm.owner_id !== userId && !isAdmin) return { status: 403 as const, error: 'Forbidden' };
  return { status: 200 as const, farm };
}

farmRoutes.get('/', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const isAdmin = user.roles.some((r) => ['super_admin', 'federal_admin'].includes(r));

  const farms = await db
    .selectFrom('farms')
    .selectAll()
    .where('deleted_at', 'is', null)
    .$if(!isAdmin, (qb) => qb.where('owner_id', '=', user.sub))
    .orderBy('created_at', 'desc')
    .execute();

  return c.json({ farms });
});

farmRoutes.post('/', zValidator('json', createFarmSchema), async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = c.req.valid('json');

  const farm = await db
    .insertInto('farms')
    .values({
      owner_id: user.sub,
      name: body.name,
      farm_type: body.farmType,
      region_id: body.regionId ?? null,
      zone_id: body.zoneId ?? null,
      woreda_id: body.woredaId ?? null,
      kebele_id: body.kebeleId ?? null,
      locality_name: body.localityName ?? null,
      latitude: body.latitude ?? null,
      longitude: body.longitude ?? null,
      size_hectares: body.sizeHectares ?? null,
      description: body.description ?? null,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return c.json({ farm }, 201);
});

farmRoutes.get('/:id', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const res = await requireOwnedFarm(db, c.req.param('id'), user.sub, user.roles.includes('super_admin'));
  if (res.status !== 200) return c.json({ error: res.error }, res.status);
  return c.json({ farm: res.farm });
});

farmRoutes.get('/:farmId/summary', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const farmId = c.req.param('farmId');
  const check = await requireOwnedFarm(db, farmId, user.sub, user.roles.includes('super_admin'));
  if (check.status !== 200) return c.json({ error: check.error }, check.status);

  const [animals, batches, workers, assets, feed, water, pastures] = await Promise.all([
    db.selectFrom('animals').select(db.fn.countAll().as('c')).where('farm_id', '=', farmId).where('status', '=', 'active').executeTakeFirst(),
    db.selectFrom('animal_batches').select(db.fn.countAll().as('c')).where('farm_id', '=', farmId).executeTakeFirst(),
    db.selectFrom('farm_workers').select(db.fn.countAll().as('c')).where('farm_id', '=', farmId).executeTakeFirst(),
    db.selectFrom('farm_assets').select(db.fn.countAll().as('c')).where('farm_id', '=', farmId).executeTakeFirst(),
    db.selectFrom('feed_inventory').select(db.fn.sum('quantity_kg').as('total_kg')).where('farm_id', '=', farmId).executeTakeFirst(),
    db.selectFrom('water_resources').select(db.fn.countAll().as('c')).where('farm_id', '=', farmId).executeTakeFirst(),
    db.selectFrom('pasture_records').select(db.fn.countAll().as('c')).where('farm_id', '=', farmId).executeTakeFirst(),
  ]);

  return c.json({
    farm: check.farm,
    summary: {
      activeAnimals: Number(animals?.c ?? 0),
      batches: Number(batches?.c ?? 0),
      workers: Number(workers?.c ?? 0),
      assets: Number(assets?.c ?? 0),
      totalFeedKg: Number(feed?.total_kg ?? 0),
      waterResources: Number(water?.c ?? 0),
      pastures: Number(pastures?.c ?? 0),
    },
  });
});

// Workers
farmRoutes.get('/:farmId/workers', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const farmId = c.req.param('farmId');
  const check = await requireOwnedFarm(db, farmId, user.sub);
  if (check.status !== 200) return c.json({ error: check.error }, check.status);

  const workers = await db.selectFrom('farm_workers').selectAll().where('farm_id', '=', farmId).orderBy('created_at', 'desc').execute();
  return c.json({ workers });
});

farmRoutes.post('/:farmId/workers', zValidator('json', createFarmWorkerSchema), async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const farmId = c.req.param('farmId');
  const check = await requireOwnedFarm(db, farmId, user.sub);
  if (check.status !== 200) return c.json({ error: check.error }, check.status);

  const body = c.req.valid('json');
  const worker = await db
    .insertInto('farm_workers')
    .values({
      farm_id: farmId,
      owner_id: user.sub,
      full_name: body.fullName,
      phone: body.phone ?? null,
      role_title: body.roleTitle,
      responsibilities: body.responsibilities ?? null,
      status: 'active',
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return c.json({ worker }, 201);
});

// Equipment & Assets
farmRoutes.get('/:farmId/assets', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const farmId = c.req.param('farmId');
  const check = await requireOwnedFarm(db, farmId, user.sub);
  if (check.status !== 200) return c.json({ error: check.error }, check.status);

  const assets = await db.selectFrom('farm_assets').selectAll().where('farm_id', '=', farmId).orderBy('created_at', 'desc').execute();
  return c.json({ assets });
});

farmRoutes.post('/:farmId/assets', zValidator('json', createFarmAssetSchema), async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const farmId = c.req.param('farmId');
  const check = await requireOwnedFarm(db, farmId, user.sub);
  if (check.status !== 200) return c.json({ error: check.error }, check.status);

  const body = c.req.valid('json');
  const asset = await db
    .insertInto('farm_assets')
    .values({
      farm_id: farmId,
      owner_id: user.sub,
      asset_type: body.assetType,
      name: body.name,
      quantity: body.quantity,
      condition: body.condition,
      estimated_value_minor: body.estimatedValueEtb !== undefined ? toMinorUnits(body.estimatedValueEtb) : null,
      notes: body.notes ?? null,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return c.json({ asset }, 201);
});

// Feed Inventory
farmRoutes.get('/:farmId/feed', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const farmId = c.req.param('farmId');
  const check = await requireOwnedFarm(db, farmId, user.sub);
  if (check.status !== 200) return c.json({ error: check.error }, check.status);

  const feed = await db.selectFrom('feed_inventory').selectAll().where('farm_id', '=', farmId).orderBy('created_at', 'desc').execute();
  return c.json({ feed });
});

farmRoutes.post('/:farmId/feed', zValidator('json', createFeedInventorySchema), async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const farmId = c.req.param('farmId');
  const check = await requireOwnedFarm(db, farmId, user.sub);
  if (check.status !== 200) return c.json({ error: check.error }, check.status);

  const body = c.req.valid('json');
  const item = await db
    .insertInto('feed_inventory')
    .values({
      farm_id: farmId,
      owner_id: user.sub,
      feed_name: body.feedName,
      feed_type: body.feedType,
      quantity_kg: body.quantityKg,
      reorder_level_kg: body.reorderLevelKg ?? null,
      unit_cost_minor: body.unitCostEtb !== undefined ? toMinorUnits(body.unitCostEtb) : null,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return c.json({ item }, 201);
});

// Water Resources
farmRoutes.get('/:farmId/water', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const farmId = c.req.param('farmId');
  const check = await requireOwnedFarm(db, farmId, user.sub);
  if (check.status !== 200) return c.json({ error: check.error }, check.status);

  const water = await db.selectFrom('water_resources').selectAll().where('farm_id', '=', farmId).orderBy('created_at', 'desc').execute();
  return c.json({ water });
});

farmRoutes.post('/:farmId/water', zValidator('json', createWaterResourceSchema), async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const farmId = c.req.param('farmId');
  const check = await requireOwnedFarm(db, farmId, user.sub);
  if (check.status !== 200) return c.json({ error: check.error }, check.status);

  const body = c.req.valid('json');
  const water = await db
    .insertInto('water_resources')
    .values({
      farm_id: farmId,
      owner_id: user.sub,
      name: body.name,
      source_type: body.sourceType,
      capacity_liters: body.capacityLiters ?? null,
      availability_status: body.availabilityStatus,
      notes: body.notes ?? null,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return c.json({ water }, 201);
});

// Pasture & Grazing
farmRoutes.get('/:farmId/pastures', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const farmId = c.req.param('farmId');
  const check = await requireOwnedFarm(db, farmId, user.sub);
  if (check.status !== 200) return c.json({ error: check.error }, check.status);

  const pastures = await db.selectFrom('pasture_records').selectAll().where('farm_id', '=', farmId).orderBy('assessed_at', 'desc').execute();
  return c.json({ pastures });
});

farmRoutes.post('/:farmId/pastures', zValidator('json', createPastureRecordSchema), async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const farmId = c.req.param('farmId');
  const check = await requireOwnedFarm(db, farmId, user.sub);
  if (check.status !== 200) return c.json({ error: check.error }, check.status);

  const body = c.req.valid('json');
  const pasture = await db
    .insertInto('pasture_records')
    .values({
      farm_id: farmId,
      owner_id: user.sub,
      paddock_name: body.paddockName,
      area_hectares: body.areaHectares ?? null,
      forage_type: body.forageType ?? null,
      condition: body.condition,
      grazing_status: body.grazingStatus,
      notes: body.notes ?? null,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return c.json({ pasture }, 201);
});

// Farm Activities
farmRoutes.get('/:farmId/activities', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const farmId = c.req.param('farmId');
  const check = await requireOwnedFarm(db, farmId, user.sub);
  if (check.status !== 200) return c.json({ error: check.error }, check.status);

  const activities = await db.selectFrom('farm_activities').selectAll().where('farm_id', '=', farmId).orderBy('activity_date', 'desc').execute();
  return c.json({ activities });
});

farmRoutes.post('/:farmId/activities', zValidator('json', createFarmActivitySchema), async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const farmId = c.req.param('farmId');
  const check = await requireOwnedFarm(db, farmId, user.sub);
  if (check.status !== 200) return c.json({ error: check.error }, check.status);

  const body = c.req.valid('json');
  const activity = await db
    .insertInto('farm_activities')
    .values({
      farm_id: farmId,
      owner_id: user.sub,
      activity_type: body.activityType,
      title: body.title,
      performed_by: body.performedBy ?? null,
      activity_date: body.activityDate ? new Date(body.activityDate) : new Date(),
      notes: body.notes ?? null,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return c.json({ activity }, 201);
});

// Farm Documents
farmRoutes.get('/:farmId/documents', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const farmId = c.req.param('farmId');
  const check = await requireOwnedFarm(db, farmId, user.sub);
  if (check.status !== 200) return c.json({ error: check.error }, check.status);

  const documents = await db.selectFrom('farm_documents').selectAll().where('farm_id', '=', farmId).orderBy('created_at', 'desc').execute();
  return c.json({ documents });
});

farmRoutes.post('/:farmId/documents', zValidator('json', createFarmDocumentSchema), async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const farmId = c.req.param('farmId');
  const check = await requireOwnedFarm(db, farmId, user.sub);
  if (check.status !== 200) return c.json({ error: check.error }, check.status);

  const body = c.req.valid('json');
  const document = await db
    .insertInto('farm_documents')
    .values({
      farm_id: farmId,
      owner_id: user.sub,
      document_type: body.documentType,
      title: body.title,
      reference_number: body.referenceNumber ?? null,
      storage_key: body.storageKey ?? null,
      notes: body.notes ?? null,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return c.json({ document }, 201);
});
