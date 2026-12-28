import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { createListingSchema, iotReadingSchema, syncBatchSchema } from '@ethio/validation';
import { fromMinorUnits, toMinorUnits } from '@ethio/shared';
import { authMiddleware, requireRole, type AppEnv } from '../middleware/auth.js';

export const ecosystemRoutes = new Hono<AppEnv>();

// Marketplace
ecosystemRoutes.get('/marketplace/listings', async (c) => {
  const db = c.get('db');
  const listings = await db
    .selectFrom('listings')
    .selectAll()
    .where('status', '=', 'active')
    .orderBy('created_at', 'desc')
    .limit(100)
    .execute();
  return c.json({
    listings: listings.map((l) => ({
      ...l,
      askingPriceEtb: fromMinorUnits(Number(l.asking_price_minor)),
    })),
  });
});

ecosystemRoutes.post(
  '/marketplace/listings',
  authMiddleware,
  zValidator('json', createListingSchema),
  async (c) => {
    const db = c.get('db');
    const user = c.get('user')!;
    const body = c.req.valid('json');
    const farm = await db.selectFrom('farms').select(['id', 'owner_id']).where('id', '=', body.farmId).executeTakeFirst();
    if (!farm) return c.json({ error: 'Farm not found' }, 404);
    if (farm.owner_id !== user.sub) return c.json({ error: 'Forbidden' }, 403);

    const listing = await db
      .insertInto('listings')
      .values({
        farm_id: body.farmId,
        seller_id: user.sub,
        category: body.category,
        species_code: body.species ?? null,
        animal_id: body.animalId ?? null,
        title: body.title,
        description: body.description,
        asking_price_minor: toMinorUnits(body.askingPriceEtb),
        quantity: body.quantity,
        location_name: body.locationName,
        status: 'active',
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return c.json({ listing }, 201);
  }
);

ecosystemRoutes.get('/marketplace/orders', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const orders = await db
    .selectFrom('orders')
    .selectAll()
    .where((eb) => eb.or([eb('buyer_id', '=', user.sub), eb('seller_id', '=', user.sub)]))
    .orderBy('created_at', 'desc')
    .execute();
  return c.json({
    orders: orders.map((o) => ({
      ...o,
      offeredPriceEtb: fromMinorUnits(Number(o.offered_price_minor)),
    })),
  });
});

ecosystemRoutes.post('/marketplace/orders', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = (await c.req.json()) as {
    listingId: string;
    quantity?: number;
    offeredPriceEtb: number;
    notes?: string;
  };
  if (!body.listingId || !body.offeredPriceEtb || body.offeredPriceEtb <= 0) {
    return c.json({ error: 'listingId and positive offeredPriceEtb are required' }, 400);
  }
  const listing = await db.selectFrom('listings').selectAll().where('id', '=', body.listingId).executeTakeFirst();
  if (!listing) return c.json({ error: 'Listing not found' }, 404);
  if (listing.seller_id === user.sub) return c.json({ error: 'Cannot place an order on your own listing' }, 400);

  const order = await db
    .insertInto('orders')
    .values({
      listing_id: listing.id,
      buyer_id: user.sub,
      seller_id: listing.seller_id,
      quantity: body.quantity ?? 1,
      offered_price_minor: toMinorUnits(body.offeredPriceEtb),
      status: 'requested',
      notes: body.notes ?? null,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return c.json({ order }, 201);
});

// IoT Sensor Hub
ecosystemRoutes.get('/iot/devices', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const devices = await db
    .selectFrom('devices')
    .select(['id', 'farm_id', 'device_code', 'name', 'status', 'last_seen_at', 'created_at'])
    .where('owner_id', '=', user.sub)
    .execute();
  return c.json({ devices });
});

ecosystemRoutes.post('/iot/devices', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = (await c.req.json()) as { farmId: string; name: string; deviceCode: string };
  if (!body.farmId || !body.name || !body.deviceCode) {
    return c.json({ error: 'farmId, name, and deviceCode are required' }, 400);
  }
  const farm = await db.selectFrom('farms').select(['id', 'owner_id']).where('id', '=', body.farmId).executeTakeFirst();
  if (!farm || farm.owner_id !== user.sub) return c.json({ error: 'Forbidden' }, 403);

  const apiKey = `ethio_iot_${crypto.randomUUID().replace(/-/g, '')}`;
  const hashBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(apiKey));
  const apiKeyHash = Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, '0')).join('');

  const device = await db
    .insertInto('devices')
    .values({
      farm_id: body.farmId,
      owner_id: user.sub,
      device_code: body.deviceCode,
      name: body.name,
      api_key_hash: apiKeyHash,
      status: 'active',
    })
    .returning(['id', 'farm_id', 'device_code', 'name', 'status'])
    .executeTakeFirstOrThrow();

  return c.json({ device, apiKeyOnce: apiKey }, 201);
});

ecosystemRoutes.get('/iot/readings', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const readings = await db
    .selectFrom('sensor_readings')
    .innerJoin('devices', 'devices.id', 'sensor_readings.device_id')
    .select([
      'sensor_readings.id',
      'sensor_readings.device_id',
      'devices.name as device_name',
      'sensor_readings.sensor_type',
      'sensor_readings.value',
      'sensor_readings.unit',
      'sensor_readings.recorded_at',
    ])
    .where('devices.owner_id', '=', user.sub)
    .orderBy('sensor_readings.recorded_at', 'desc')
    .limit(50)
    .execute();
  return c.json({ readings });
});

ecosystemRoutes.post('/iot/readings', zValidator('json', iotReadingSchema), async (c) => {
  const db = c.get('db');
  const apiKey = c.req.header('x-device-api-key');
  if (!apiKey) return c.json({ error: 'x-device-api-key header required' }, 401);

  const hashBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(apiKey));
  const apiKeyHash = Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  const body = c.req.valid('json');

  const device = await db
    .selectFrom('devices')
    .select(['id', 'farm_id', 'api_key_hash'])
    .where('id', '=', body.deviceId)
    .executeTakeFirst();

  if (!device || device.api_key_hash !== apiKeyHash) {
    return c.json({ error: 'Invalid device credentials' }, 401);
  }

  const reading = await db
    .insertInto('sensor_readings')
    .values({
      device_id: device.id,
      farm_id: device.farm_id,
      sensor_type: body.sensorType,
      value: body.value,
      unit: body.unit,
      recorded_at: body.recordedAt ? new Date(body.recordedAt) : new Date(),
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  await db.updateTable('devices').set({ last_seen_at: new Date() }).where('id', '=', device.id).execute();

  return c.json({ reading }, 201);
});

// Extension Field Visits
ecosystemRoutes.get(
  '/extension/visits',
  authMiddleware,
  requireRole('extension_worker', 'kebele_officer', 'woreda_admin', 'zone_admin', 'regional_admin', 'federal_admin'),
  async (c) => {
    const db = c.get('db');
    const user = c.get('user')!;
    const visits = await db
      .selectFrom('field_visits')
      .selectAll()
      .where('extension_worker_id', '=', user.sub)
      .orderBy('visited_at', 'desc')
      .limit(50)
      .execute();
    return c.json({ visits });
  }
);

ecosystemRoutes.post(
  '/extension/visits',
  authMiddleware,
  requireRole('extension_worker', 'kebele_officer', 'woreda_admin'),
  async (c) => {
    const db = c.get('db');
    const user = c.get('user')!;
    const body = (await c.req.json()) as {
      farmId: string;
      purpose: string;
      observations: string;
      recommendations?: string;
      latitude?: number;
      longitude?: number;
      gpsAccuracyMeters?: number;
    };
    if (!body.farmId || !body.purpose || !body.observations) {
      return c.json({ error: 'farmId, purpose, and observations are required' }, 400);
    }
    const visit = await db
      .insertInto('field_visits')
      .values({
        extension_worker_id: user.sub,
        farm_id: body.farmId,
        purpose: body.purpose,
        observations: body.observations,
        recommendations: body.recommendations ?? null,
        latitude: body.latitude ?? null,
        longitude: body.longitude ?? null,
        gps_accuracy_meters: body.gpsAccuracyMeters ?? null,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return c.json({ visit }, 201);
  }
);

// Climate / Weather Adapter (Open-Meteo)
ecosystemRoutes.get('/weather', async (c) => {
  const lat = Number(c.req.query('lat') ?? 9.03); // Addis Ababa default
  const lon = Number(c.req.query('lon') ?? 38.74);
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,precipitation&daily=temperature_2m_max,precipitation_sum&timezone=Africa%2FAddis_Ababa`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return c.json({
      source: 'Open-Meteo (open-meteo.com)',
      available: true,
      observedAt: new Date().toISOString(),
      data,
    });
  } catch {
    return c.json({
      source: 'Open-Meteo',
      available: false,
      observedAt: new Date().toISOString(),
      limitation: 'External weather service unreachable from current environment.',
    });
  }
});

// Offline Sync Batch Endpoint (Idempotent)
ecosystemRoutes.post('/sync/batch', authMiddleware, zValidator('json', syncBatchSchema), async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = c.req.valid('json');

  const applied: string[] = [];
  const duplicates: string[] = [];
  const conflicts: Array<{ operationId: string; reason: string }> = [];
  const failed: Array<{ operationId: string; error: string }> = [];

  for (const op of body.operations) {
    const existing = await db
      .selectFrom('sync_operations')
      .select('id')
      .where('idempotency_key', '=', op.idempotencyKey)
      .executeTakeFirst();

    if (existing) {
      duplicates.push(op.id);
      continue;
    }

    try {
      await db
        .insertInto('sync_operations')
        .values({
          id: op.id,
          idempotency_key: op.idempotencyKey,
          device_id: body.deviceId,
          user_id: user.sub,
          entity_type: op.entityType,
          entity_id: op.entityId,
          operation_type: op.operationType,
          payload: op.payload,
          status: 'applied',
          created_at: new Date(op.createdAt),
        })
        .execute();
      applied.push(op.id);
    } catch (err) {
      failed.push({
        operationId: op.id,
        error: err instanceof Error ? err.message : 'Sync error',
      });
    }
  }

  return c.json({ applied, duplicates, conflicts, failed });
});

// Government / Admin Overview
ecosystemRoutes.get(
  '/admin/overview',
  authMiddleware,
  requireRole('federal_admin', 'regional_admin', 'zone_admin', 'woreda_admin', 'kebele_officer'),
  async (c) => {
    const db = c.get('db');
    const [farms, animals, reports, passports] = await Promise.all([
      db.selectFrom('farms').select(db.fn.countAll().as('count')).executeTakeFirst(),
      db.selectFrom('animals').select(db.fn.countAll().as('count')).executeTakeFirst(),
      db.selectFrom('disease_reports').select(db.fn.countAll().as('count')).executeTakeFirst(),
      db.selectFrom('credit_passports').select(db.fn.countAll().as('count')).executeTakeFirst(),
    ]);
    return c.json({
      stats: {
        totalFarms: Number(farms?.count ?? 0),
        totalAnimals: Number(animals?.count ?? 0),
        totalDiseaseReports: Number(reports?.count ?? 0),
        totalCreditPassports: Number(passports?.count ?? 0),
      },
    });
  }
);
