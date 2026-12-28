import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { createFarmSchema } from '@ethio/validation';
import { authMiddleware, type AppEnv } from '../middleware/auth.js';

export const farmRoutes = new Hono<AppEnv>();

farmRoutes.use('*', authMiddleware);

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
  const farm = await db
    .selectFrom('farms')
    .selectAll()
    .where('id', '=', c.req.param('id'))
    .where('deleted_at', 'is', null)
    .executeTakeFirst();

  if (!farm) return c.json({ error: 'Farm not found' }, 404);
  if (farm.owner_id !== user.sub && !user.roles.includes('super_admin')) {
    return c.json({ error: 'Forbidden' }, 403);
  }
  return c.json({ farm });
});
