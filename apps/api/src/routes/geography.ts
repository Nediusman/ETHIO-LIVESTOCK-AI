import { Hono } from 'hono';
import { ETHIOPIAN_BREEDS, ETHIOPIAN_REGIONS } from '@ethio/shared';
import type { AppEnv } from '../middleware/auth.js';

export const geographyRoutes = new Hono<AppEnv>();

geographyRoutes.get('/regions', async (c) => {
  const db = c.get('db');
  const rows = await db.selectFrom('regions').selectAll().orderBy('name', 'asc').execute();
  if (rows.length > 0) return c.json({ regions: rows });
  return c.json({ regions: ETHIOPIAN_REGIONS });
});

geographyRoutes.get('/regions/:regionId/zones', async (c) => {
  const db = c.get('db');
  const zones = await db
    .selectFrom('zones')
    .selectAll()
    .where('region_id', '=', c.req.param('regionId'))
    .orderBy('name', 'asc')
    .execute();
  return c.json({ zones });
});

geographyRoutes.get('/zones/:zoneId/woredas', async (c) => {
  const db = c.get('db');
  const woredas = await db
    .selectFrom('woredas')
    .selectAll()
    .where('zone_id', '=', c.req.param('zoneId'))
    .orderBy('name', 'asc')
    .execute();
  return c.json({ woredas });
});

geographyRoutes.get('/woredas/:woredaId/kebeles', async (c) => {
  const db = c.get('db');
  const kebeles = await db
    .selectFrom('kebeles')
    .selectAll()
    .where('woreda_id', '=', c.req.param('woredaId'))
    .orderBy('name', 'asc')
    .execute();
  return c.json({ kebeles });
});

geographyRoutes.get('/breeds', async (c) => {
  const species = c.req.query('species');
  const db = c.get('db');
  const rows = await db
    .selectFrom('breeds')
    .innerJoin('species', 'species.id', 'breeds.species_id')
    .select([
      'breeds.id',
      'breeds.code',
      'breeds.name',
      'breeds.origin',
      'breeds.purpose',
      'breeds.is_indigenous',
      'species.code as species_code',
    ])
    .$if(Boolean(species), (qb) => qb.where('species.code', '=', species!))
    .execute();

  if (rows.length > 0) return c.json({ breeds: rows });
  const fallback = species ? ETHIOPIAN_BREEDS.filter((b) => b.species === species) : ETHIOPIAN_BREEDS;
  return c.json({ breeds: fallback });
});
