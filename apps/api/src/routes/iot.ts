import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { iotReadingSchema } from '@ethio/validation';
import { authMiddleware, type AppEnv } from '../middleware/auth.js';

async function sha256Hex(val: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(val));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export const iotRoutes = new Hono<AppEnv>();

iotRoutes.get('/devices', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const devices = await db
    .selectFrom('devices')
    .select(['id', 'farm_id', 'device_code', 'name', 'status', 'last_seen_at', 'created_at'])
    .where('owner_id', '=', user.sub)
    .orderBy('created_at', 'desc')
    .execute();
  return c.json({ devices });
});

iotRoutes.post('/devices', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = (await c.req.json()) as { farmId: string; name: string; deviceCode: string };
  if (!body.farmId || !body.name || !body.deviceCode) {
    return c.json({ error: 'farmId, name, and deviceCode are required' }, 400);
  }
  const farm = await db.selectFrom('farms').select(['id', 'owner_id']).where('id', '=', body.farmId).executeTakeFirst();
  if (!farm || farm.owner_id !== user.sub) return c.json({ error: 'Forbidden' }, 403);

  const apiKey = `ethio_iot_${crypto.randomUUID().replace(/-/g, '')}`;
  const apiKeyHash = await sha256Hex(apiKey);

  const device = await db.transaction().execute(async (trx) => {
    const created = await trx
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

    await trx
      .insertInto('device_assignments')
      .values({ device_id: created.id, farm_id: body.farmId, assigned_by: user.sub, notes: 'Initial assignment' })
      .execute();

    return created;
  });

  return c.json({ device, apiKeyOnce: apiKey }, 201);
});

iotRoutes.post('/devices/:id/rotate-key', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const newKey = `ethio_iot_${crypto.randomUUID().replace(/-/g, '')}`;
  const apiKeyHash = await sha256Hex(newKey);

  const updated = await db
    .updateTable('devices')
    .set({ api_key_hash: apiKeyHash, status: 'active' })
    .where('id', '=', c.req.param('id') ?? '')
    .where('owner_id', '=', user.sub)
    .returning(['id', 'device_code', 'status'])
    .executeTakeFirst();

  if (!updated) return c.json({ error: 'Device not found' }, 404);
  return c.json({ device: updated, apiKeyOnce: newKey });
});

iotRoutes.post('/devices/:id/revoke', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const updated = await db
    .updateTable('devices')
    .set({ status: 'revoked' })
    .where('id', '=', c.req.param('id') ?? '')
    .where('owner_id', '=', user.sub)
    .returning(['id', 'device_code', 'status'])
    .executeTakeFirst();

  if (!updated) return c.json({ error: 'Device not found' }, 404);
  return c.json({ device: updated });
});

iotRoutes.post('/devices/:id/assign', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = (await c.req.json()) as { farmId: string; notes?: string };
  if (!body.farmId) return c.json({ error: 'farmId is required' }, 400);

  const farm = await db.selectFrom('farms').select(['id', 'owner_id']).where('id', '=', body.farmId).executeTakeFirst();
  if (!farm || farm.owner_id !== user.sub) return c.json({ error: 'Forbidden' }, 403);

  const updated = await db.transaction().execute(async (trx) => {
    const dev = await trx
      .updateTable('devices')
      .set({ farm_id: body.farmId })
      .where('id', '=', c.req.param('id') ?? '')
      .where('owner_id', '=', user.sub)
      .returning(['id', 'farm_id', 'device_code'])
      .executeTakeFirst();
    if (!dev) return null;

    await trx
      .insertInto('device_assignments')
      .values({ device_id: dev.id, farm_id: body.farmId, assigned_by: user.sub, notes: body.notes ?? null })
      .execute();

    return dev;
  });

  if (!updated) return c.json({ error: 'Device not found' }, 404);
  return c.json({ device: updated });
});

iotRoutes.get('/readings', authMiddleware, async (c) => {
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

// Device-Authenticated Telemetry Ingestion (with Replay Protection + Threshold Evaluation)
iotRoutes.post('/readings', zValidator('json', iotReadingSchema), async (c) => {
  const db = c.get('db');
  const apiKey = c.req.header('x-device-api-key');
  if (!apiKey) return c.json({ error: 'x-device-api-key header required' }, 401);

  const apiKeyHash = await sha256Hex(apiKey);
  const body = c.req.valid('json');

  const device = await db
    .selectFrom('devices')
    .select(['id', 'farm_id', 'owner_id', 'name', 'status', 'api_key_hash'])
    .where('id', '=', body.deviceId)
    .executeTakeFirst();

  if (!device || device.api_key_hash !== apiKeyHash) {
    return c.json({ error: 'Invalid device credentials' }, 401);
  }
  if (device.status !== 'active') {
    return c.json({ error: 'Device is revoked or inactive' }, 403);
  }

  const recordedAt = body.recordedAt ? new Date(body.recordedAt) : new Date();
  const ageMs = Date.now() - recordedAt.getTime();
  if (ageMs > 24 * 3600 * 1000 || ageMs < -5 * 60 * 1000) {
    return c.json({ error: 'Rejected reading: timestamp outside valid replay window' }, 400);
  }

  // Duplicate check
  const duplicate = await db
    .selectFrom('sensor_readings')
    .select('id')
    .where('device_id', '=', device.id)
    .where('sensor_type', '=', body.sensorType)
    .where('recorded_at', '=', recordedAt)
    .executeTakeFirst();
  if (duplicate) {
    return c.json({ deduplicated: true, readingId: duplicate.id }, 200);
  }

  const reading = await db
    .insertInto('sensor_readings')
    .values({
      device_id: device.id,
      farm_id: device.farm_id,
      sensor_type: body.sensorType,
      value: body.value,
      unit: body.unit,
      recorded_at: recordedAt,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  await db.updateTable('devices').set({ last_seen_at: new Date() }).where('id', '=', device.id).execute();

  // Evaluate threshold rules
  const rules = await db
    .selectFrom('sensor_threshold_rules')
    .selectAll()
    .where('device_id', '=', device.id)
    .where('sensor_type', '=', body.sensorType)
    .where('active', '=', true)
    .execute();

  const triggeredAlerts: unknown[] = [];
  for (const rule of rules) {
    const belowMin = rule.min_value !== null && body.value < rule.min_value;
    const aboveMax = rule.max_value !== null && body.value > rule.max_value;
    if (belowMin || aboveMax) {
      const note = belowMin
        ? `Below minimum threshold (${body.value} < ${rule.min_value} ${body.unit})`
        : `Above maximum threshold (${body.value} > ${rule.max_value} ${body.unit})`;

      const alert = await db
        .insertInto('device_alerts')
        .values({
          device_id: device.id,
          farm_id: device.farm_id,
          owner_id: device.owner_id,
          rule_id: rule.id,
          sensor_type: body.sensorType,
          observed_value: body.value,
          threshold_note: note,
          severity: rule.severity,
          status: 'open',
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      await db
        .insertInto('notifications')
        .values({
          user_id: device.owner_id,
          category: 'iot_alert',
          title: `IoT Alert: ${device.name} (${body.sensorType})`,
          body: note,
          channel: 'in_app',
          status: 'sent',
        })
        .execute();

      triggeredAlerts.push(alert);
    }
  }

  return c.json({ reading, alertsTriggered: triggeredAlerts }, 201);
});

iotRoutes.get('/thresholds', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const rules = await db.selectFrom('sensor_threshold_rules').selectAll().where('owner_id', '=', user.sub).execute();
  return c.json({ rules });
});

iotRoutes.post('/thresholds', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = (await c.req.json()) as {
    deviceId: string;
    sensorType: string;
    minValue?: number;
    maxValue?: number;
    severity?: 'warning' | 'critical';
  };
  if (!body.deviceId || !body.sensorType) {
    return c.json({ error: 'deviceId and sensorType are required' }, 400);
  }
  const device = await db.selectFrom('devices').select(['id', 'farm_id', 'owner_id']).where('id', '=', body.deviceId).executeTakeFirst();
  if (!device || device.owner_id !== user.sub) return c.json({ error: 'Forbidden' }, 403);

  const rule = await db
    .insertInto('sensor_threshold_rules')
    .values({
      device_id: device.id,
      farm_id: device.farm_id,
      owner_id: user.sub,
      sensor_type: body.sensorType,
      min_value: body.minValue ?? null,
      max_value: body.maxValue ?? null,
      severity: body.severity ?? 'warning',
      active: true,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return c.json({ rule }, 201);
});

iotRoutes.get('/alerts', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const alerts = await db
    .selectFrom('device_alerts')
    .selectAll()
    .where('owner_id', '=', user.sub)
    .orderBy('created_at', 'desc')
    .execute();
  return c.json({ alerts });
});

iotRoutes.post('/alerts/:id/acknowledge', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const updated = await db
    .updateTable('device_alerts')
    .set({ status: 'acknowledged', acknowledged_by: user.sub })
    .where('id', '=', c.req.param('id') ?? '')
    .where('owner_id', '=', user.sub)
    .returningAll()
    .executeTakeFirst();
  if (!updated) return c.json({ error: 'Alert not found' }, 404);
  return c.json({ alert: updated });
});

iotRoutes.post('/alerts/:id/resolve', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const updated = await db
    .updateTable('device_alerts')
    .set({ status: 'resolved', resolved_at: new Date() })
    .where('id', '=', c.req.param('id') ?? '')
    .where('owner_id', '=', user.sub)
    .returningAll()
    .executeTakeFirst();
  if (!updated) return c.json({ error: 'Alert not found' }, 404);
  return c.json({ alert: updated });
});

iotRoutes.get('/health', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const devices = await db
    .selectFrom('devices')
    .select(['id', 'name', 'device_code', 'status', 'last_seen_at'])
    .where('owner_id', '=', user.sub)
    .execute();

  const cutoff = Date.now() - 60 * 60 * 1000;
  return c.json({
    devices: devices.map((d) => ({
      ...d,
      connectionStatus:
        d.status !== 'active'
          ? 'revoked'
          : d.last_seen_at && new Date(d.last_seen_at).getTime() >= cutoff
            ? 'connected'
            : 'disconnected',
    })),
  });
});
