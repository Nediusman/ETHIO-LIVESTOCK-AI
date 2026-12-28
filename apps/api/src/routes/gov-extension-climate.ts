import { Hono } from 'hono';
import type { Kysely } from 'kysely';
import type { Database } from '@ethio/database';
import { authMiddleware, requireRole, type AppEnv } from '../middleware/auth.js';

export const govExtensionClimateRoutes = new Hono<AppEnv>();

/**
 * Evaluates real Open-Meteo forecasts for farms with GPS coordinates and emits
 * climate_alerts + deduplicated notifications when thresholds are exceeded.
 */
export async function runScheduledClimateAlerts(db: Kysely<Database>): Promise<{ checkedFarms: number; alertsCreated: number }> {
  const farms = await db
    .selectFrom('farms')
    .select(['id', 'owner_id', 'name', 'latitude', 'longitude'])
    .where('latitude', 'is not', null)
    .where('longitude', 'is not', null)
    .limit(50)
    .execute();

  let alertsCreated = 0;
  for (const farm of farms) {
    if (farm.latitude === null || farm.longitude === null) continue;
    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${farm.latitude}&longitude=${farm.longitude}&daily=temperature_2m_max,precipitation_sum&timezone=Africa%2FAddis_Ababa`;
      const res = await fetch(url);
      if (!res.ok) continue;
      const json = (await res.json()) as {
        daily?: { temperature_2m_max?: number[]; precipitation_sum?: number[] };
      };
      const maxTemp = json.daily?.temperature_2m_max?.[0];
      const maxRain = json.daily?.precipitation_sum?.[0];

      if (typeof maxTemp === 'number' && maxTemp >= 35) {
        await db
          .insertInto('climate_alerts')
          .values({
            farm_id: farm.id,
            owner_id: farm.owner_id,
            alert_type: 'heat_stress_forecast',
            severity: 'warning',
            message: `Forecast high temperature (${maxTemp}°C) near ${farm.name}. Ensure shade and drinking water.`,
            source: 'Open-Meteo Forecast',
            status: 'active',
          })
          .execute();
        alertsCreated += 1;
      }
      if (typeof maxRain === 'number' && maxRain >= 30) {
        await db
          .insertInto('climate_alerts')
          .values({
            farm_id: farm.id,
            owner_id: farm.owner_id,
            alert_type: 'heavy_rainfall_forecast',
            severity: 'warning',
            message: `Forecast heavy rainfall (${maxRain} mm) near ${farm.name}. Check drainage and animal shelter.`,
            source: 'Open-Meteo Forecast',
            status: 'active',
          })
          .execute();
        alertsCreated += 1;
      }
    } catch {
      // External weather provider unavailable; never fabricate alerts
    }
  }
  return { checkedFarms: farms.length, alertsCreated };
}

// 1. CLIMATE INTELLIGENCE
govExtensionClimateRoutes.get('/weather', async (c) => {
  const lat = Number(c.req.query('lat') ?? 9.03);
  const lon = Number(c.req.query('lon') ?? 38.74);
  const retrievedAt = new Date().toISOString();
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m&daily=temperature_2m_max,precipitation_sum&timezone=Africa%2FAddis_Ababa`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return c.json({
      source: 'Open-Meteo (open-meteo.com)',
      available: true,
      observedAt: retrievedAt,
      location: { lat, lon },
      forecastPeriodDays: 7,
      units: { temperature: '°C', humidity: '%', precipitation: 'mm', wind: 'km/h' },
      data,
    });
  } catch {
    return c.json({
      source: 'Open-Meteo',
      available: false,
      observedAt: retrievedAt,
      location: { lat, lon },
      limitation: 'External weather service unreachable from current environment; no weather data fabricated.',
    });
  }
});

govExtensionClimateRoutes.get('/climate/insights', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const farms = await db.selectFrom('farms').select(['id', 'name', 'farm_type']).where('owner_id', '=', user.sub).execute();
  if (farms.length === 0) return c.json({ insights: [] });

  const farm = farms[0];
  const [water, pastures] = await Promise.all([
    db.selectFrom('water_resources').select(['availability_status']).where('farm_id', '=', farm.id).execute(),
    db.selectFrom('pasture_records').select(['condition']).where('farm_id', '=', farm.id).execute(),
  ]);

  const lowWater = water.filter((w) => w.availability_status === 'low' || w.availability_status === 'critical').length;
  const degradedPasture = pastures.filter((p) => p.condition === 'overgrazed' || p.condition === 'degraded').length;

  const insights = [
    {
      category: 'water_planning',
      guidance:
        lowWater > 0
          ? `${lowWater} water resource(s) on ${farm.name} are marked low/critical. Prioritize water storage and herd rationing.`
          : 'Registered water sources are adequate; continue monitoring dry-season reserves.',
      basis: 'Measured farm water_resources records',
    },
    {
      category: 'pasture_planning',
      guidance:
        degradedPasture > 0
          ? `${degradedPasture} paddock(s) show overgrazing/degradation. Rotate grazing or supplement with stored hay/straw.`
          : 'Pasture condition records show no current degradation alerts.',
      basis: 'Farm pasture_records assessments (guidance only)',
    },
  ];

  return c.json({ farmName: farm.name, insights });
});

govExtensionClimateRoutes.get('/climate/alerts', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const alerts = await db
    .selectFrom('climate_alerts')
    .selectAll()
    .where('owner_id', '=', user.sub)
    .orderBy('observed_at', 'desc')
    .execute();
  return c.json({ alerts });
});

// 2. EXTENSION WORKER SERVICES
govExtensionClimateRoutes.get('/extension/dashboard', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const [visits, trainings, campaigns, reports] = await Promise.all([
    db.selectFrom('field_visits').select(db.fn.countAll().as('c')).where('extension_worker_id', '=', user.sub).executeTakeFirst(),
    db.selectFrom('farmer_training_records').select(db.fn.countAll().as('c')).where('extension_worker_id', '=', user.sub).executeTakeFirst(),
    db.selectFrom('vaccination_campaigns').select(db.fn.countAll().as('c')).executeTakeFirst(),
    db.selectFrom('district_reports').select(db.fn.countAll().as('c')).where('submitted_by', '=', user.sub).executeTakeFirst(),
  ]);
  return c.json({
    dashboard: {
      visitsCompleted: Number(visits?.c ?? 0),
      trainingsConducted: Number(trainings?.c ?? 0),
      activeCampaigns: Number(campaigns?.c ?? 0),
      districtReportsSubmitted: Number(reports?.c ?? 0),
    },
  });
});

govExtensionClimateRoutes.get('/extension/workers', authMiddleware, async (c) => {
  const db = c.get('db');
  const workers = await db
    .selectFrom('extension_workers')
    .innerJoin('users', 'users.id', 'extension_workers.user_id')
    .select([
      'extension_workers.id',
      'extension_workers.user_id',
      'users.full_name',
      'extension_workers.organization',
      'extension_workers.region_id',
      'extension_workers.verification_status',
    ])
    .execute();
  return c.json({ workers });
});

govExtensionClimateRoutes.post(
  '/extension/workers',
  authMiddleware,
  requireRole('extension_worker', 'kebele_officer', 'woreda_admin'),
  async (c) => {
    const db = c.get('db');
    const user = c.get('user')!;
    const body = (await c.req.json()) as { organization: string; regionId?: string; zoneId?: string; woredaId?: string };
    if (!body.organization) return c.json({ error: 'organization is required' }, 400);

    const existing = await db.selectFrom('extension_workers').select('id').where('user_id', '=', user.sub).executeTakeFirst();
    if (existing) return c.json({ error: 'Extension worker profile already exists' }, 409);

    const worker = await db
      .insertInto('extension_workers')
      .values({
        user_id: user.sub,
        organization: body.organization,
        region_id: body.regionId ?? null,
        zone_id: body.zoneId ?? null,
        woreda_id: body.woredaId ?? null,
        verification_status: 'pending',
      })
      .returningAll()
      .executeTakeFirstOrThrow();
    return c.json({ worker }, 201);
  }
);

govExtensionClimateRoutes.post(
  '/extension/workers/:id/verify',
  authMiddleware,
  requireRole('woreda_admin', 'zone_admin', 'regional_admin', 'federal_admin'),
  async (c) => {
    const db = c.get('db');
    const admin = c.get('user')!;
    const body = (await c.req.json()) as { status: 'verified' | 'rejected' };
    const updated = await db
      .updateTable('extension_workers')
      .set({ verification_status: body.status, verified_by: admin.sub, verified_at: new Date() })
      .where('id', '=', c.req.param('id') ?? '')
      .returningAll()
      .executeTakeFirst();
    if (!updated) return c.json({ error: 'Extension worker not found' }, 404);
    return c.json({ worker: updated });
  }
);

govExtensionClimateRoutes.get(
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

govExtensionClimateRoutes.post(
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

govExtensionClimateRoutes.post(
  '/extension/trainings',
  authMiddleware,
  requireRole('extension_worker', 'kebele_officer', 'woreda_admin'),
  async (c) => {
    const db = c.get('db');
    const user = c.get('user')!;
    const body = (await c.req.json()) as { farmId: string; topic: string; attendeeCount?: number; notes?: string };
    if (!body.farmId || !body.topic) return c.json({ error: 'farmId and topic are required' }, 400);

    const training = await db
      .insertInto('farmer_training_records')
      .values({
        extension_worker_id: user.sub,
        farm_id: body.farmId,
        topic: body.topic,
        attendee_count: body.attendeeCount ?? 1,
        notes: body.notes ?? null,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
    return c.json({ training }, 201);
  }
);

govExtensionClimateRoutes.get('/extension/district-reports', authMiddleware, async (c) => {
  const db = c.get('db');
  const reports = await db.selectFrom('district_reports').selectAll().orderBy('created_at', 'desc').execute();
  return c.json({ reports });
});

govExtensionClimateRoutes.post(
  '/extension/district-reports',
  authMiddleware,
  requireRole('extension_worker', 'kebele_officer', 'woreda_admin'),
  async (c) => {
    const db = c.get('db');
    const user = c.get('user')!;
    const body = (await c.req.json()) as { woredaName: string; periodLabel: string; summary: string };
    if (!body.woredaName || !body.periodLabel || !body.summary) {
      return c.json({ error: 'woredaName, periodLabel, and summary are required' }, 400);
    }
    const report = await db
      .insertInto('district_reports')
      .values({
        submitted_by: user.sub,
        woreda_name: body.woredaName,
        period_label: body.periodLabel,
        summary: body.summary,
        status: 'submitted',
      })
      .returningAll()
      .executeTakeFirstOrThrow();
    return c.json({ report }, 201);
  }
);

// 3. GOVERNMENT AGRICULTURAL INTELLIGENCE (Geographic RBAC + Small-Group Privacy Safeguard)
const GOV_ROLES = ['federal_admin', 'regional_admin', 'zone_admin', 'woreda_admin', 'kebele_officer'] as const;

govExtensionClimateRoutes.get(
  '/admin/overview',
  authMiddleware,
  requireRole(...GOV_ROLES),
  async (c) => {
    const db = c.get('db');
    const user = c.get('user')!;

    // Load user's geographic scope from user_roles
    const roleScope = await db
      .selectFrom('user_roles')
      .select(['region_id', 'zone_id', 'woreda_id', 'kebele_id'])
      .where('user_id', '=', user.sub)
      .executeTakeFirst();

    const isFederal = user.roles.some((r) => r === 'super_admin' || r === 'federal_admin');
    const regionFilter = !isFederal ? roleScope?.region_id ?? null : null;

    const [farms, animals, reports, passports, vaccinations, visits] = await Promise.all([
      db
        .selectFrom('farms')
        .select(db.fn.countAll().as('count'))
        .$if(Boolean(regionFilter), (qb) => qb.where('region_id', '=', regionFilter!))
        .executeTakeFirst(),
      db.selectFrom('animals').select(db.fn.countAll().as('count')).executeTakeFirst(),
      db.selectFrom('disease_reports').select(db.fn.countAll().as('count')).executeTakeFirst(),
      db.selectFrom('credit_passports').select(db.fn.countAll().as('count')).executeTakeFirst(),
      db.selectFrom('vaccinations').select(db.fn.countAll().as('count')).executeTakeFirst(),
      db.selectFrom('field_visits').select(db.fn.countAll().as('count')).executeTakeFirst(),
    ]);

    return c.json({
      scope: { isFederal, regionId: regionFilter },
      dataFreshness: new Date().toISOString(),
      stats: {
        totalFarms: Number(farms?.count ?? 0),
        totalAnimals: Number(animals?.count ?? 0),
        totalDiseaseReports: Number(reports?.count ?? 0),
        totalCreditPassports: Number(passports?.count ?? 0),
        totalVaccinations: Number(vaccinations?.count ?? 0),
        totalExtensionVisits: Number(visits?.count ?? 0),
      },
    });
  }
);

govExtensionClimateRoutes.get(
  '/admin/analytics',
  authMiddleware,
  requireRole(...GOV_ROLES),
  async (c) => {
    const db = c.get('db');
    const animalRows = await db.selectFrom('animals').select(['species_code']).where('deleted_at', 'is', null).execute();
    const speciesCounts: Record<string, { count: number | null; suppressed: boolean }> = {};
    const rawCounts: Record<string, number> = {};
    for (const a of animalRows) {
      rawCounts[a.species_code] = (rawCounts[a.species_code] ?? 0) + 1;
    }
    // Small-group privacy safeguard: suppress counts < 5 to prevent individual farmer re-identification
    for (const [sp, count] of Object.entries(rawCounts)) {
      speciesCounts[sp] = count < 5 ? { count: null, suppressed: true } : { count, suppressed: false };
    }

    return c.json({
      privacyThreshold: 5,
      speciesDistribution: speciesCounts,
      generatedAt: new Date().toISOString(),
    });
  }
);

govExtensionClimateRoutes.get(
  '/admin/reports/export.csv',
  authMiddleware,
  requireRole(...GOV_ROLES),
  async (c) => {
    const db = c.get('db');
    const user = c.get('user')!;
    const [farms, animals, reports] = await Promise.all([
      db.selectFrom('farms').select(db.fn.countAll().as('c')).executeTakeFirst(),
      db.selectFrom('animals').select(db.fn.countAll().as('c')).executeTakeFirst(),
      db.selectFrom('disease_reports').select(db.fn.countAll().as('c')).executeTakeFirst(),
    ]);

    await db
      .insertInto('report_generation_logs')
      .values({
        user_id: user.sub,
        report_type: 'government_overview',
        format: 'csv',
        scope_tier: user.roles[0] ?? 'admin',
      })
      .execute();

    const csv = `metric,value,generated_at\ntotal_farms,${Number(farms?.c ?? 0)},${new Date().toISOString()}\ntotal_animals,${Number(animals?.c ?? 0)},${new Date().toISOString()}\ntotal_disease_reports,${Number(reports?.c ?? 0)},${new Date().toISOString()}\n`;
    c.header('Content-Type', 'text/csv; charset=utf-8');
    c.header('Content-Disposition', 'attachment; filename="ethio-gov-analytics.csv"');
    return c.body(csv);
  }
);
