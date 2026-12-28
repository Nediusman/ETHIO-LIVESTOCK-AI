import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { createHealthConcernSchema, vetDiagnosisSchema } from '@ethio/validation';
import { authMiddleware, requireRole, type AppEnv } from '../middleware/auth.js';

export const veterinaryRoutes = new Hono<AppEnv>();

veterinaryRoutes.use('*', authMiddleware);

veterinaryRoutes.get('/concerns', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const isVetOrAdmin = user.roles.some((r) =>
    ['veterinarian', 'super_admin', 'federal_admin', 'regional_admin'].includes(r)
  );

  const reports = await db
    .selectFrom('disease_reports')
    .selectAll()
    .$if(!isVetOrAdmin, (qb) => qb.where('owner_id', '=', user.sub))
    .orderBy('created_at', 'desc')
    .limit(100)
    .execute();

  return c.json({ reports });
});

veterinaryRoutes.post('/concerns', zValidator('json', createHealthConcernSchema), async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = c.req.valid('json');

  const farm = await db.selectFrom('farms').select(['id', 'owner_id']).where('id', '=', body.farmId).executeTakeFirst();
  if (!farm) return c.json({ error: 'Farm not found' }, 404);
  if (farm.owner_id !== user.sub && !user.roles.includes('extension_worker')) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  const report = await db
    .insertInto('disease_reports')
    .values({
      farm_id: body.farmId,
      owner_id: farm.owner_id,
      animal_id: body.animalId ?? null,
      batch_id: body.batchId ?? null,
      reported_by: user.sub,
      symptoms: JSON.stringify(body.symptoms) as unknown as string[],
      severity: body.severity,
      status_level: 'farmer_reported',
      notes: body.notes ?? null,
      medications: JSON.stringify([]) as unknown as Array<{ name: string; dosage: string; durationDays: number }>,
      latitude: body.latitude ?? null,
      longitude: body.longitude ?? null,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return c.json({ report }, 201);
});

veterinaryRoutes.post(
  '/diagnose',
  requireRole('veterinarian'),
  zValidator('json', vetDiagnosisSchema),
  async (c) => {
    const db = c.get('db');
    const user = c.get('user')!;
    const body = c.req.valid('json');

    const updated = await db
      .updateTable('disease_reports')
      .set({
        diagnosis: body.diagnosis,
        status_level: body.statusLevel,
        treatment_plan: body.treatmentPlan,
        medications: JSON.stringify(body.medications) as unknown as Array<{ name: string; dosage: string; durationDays: number }>,
        diagnosed_by: user.sub,
        diagnosed_at: new Date(),
        follow_up_date: body.followUpDate ? new Date(body.followUpDate) : null,
        updated_at: new Date(),
      })
      .where('id', '=', body.diseaseReportId)
      .returningAll()
      .executeTakeFirst();

    if (!updated) return c.json({ error: 'Disease report not found' }, 404);
    return c.json({ report: updated });
  }
);

veterinaryRoutes.get('/vaccinations', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const vaccinations = await db
    .selectFrom('vaccinations')
    .selectAll()
    .where('owner_id', '=', user.sub)
    .orderBy('administered_at', 'desc')
    .execute();
  return c.json({ vaccinations });
});

veterinaryRoutes.post('/vaccinations', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = (await c.req.json()) as {
    farmId: string;
    animalId?: string;
    batchId?: string;
    vaccineName: string;
    nextDueAt?: string;
    batchNumber?: string;
    notes?: string;
  };
  if (!body.farmId || !body.vaccineName) {
    return c.json({ error: 'farmId and vaccineName are required' }, 400);
  }
  const farm = await db.selectFrom('farms').select(['id', 'owner_id']).where('id', '=', body.farmId).executeTakeFirst();
  if (!farm) return c.json({ error: 'Farm not found' }, 404);
  if (farm.owner_id !== user.sub && !user.roles.includes('veterinarian')) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  const record = await db
    .insertInto('vaccinations')
    .values({
      farm_id: body.farmId,
      owner_id: farm.owner_id,
      animal_id: body.animalId ?? null,
      batch_id: body.batchId ?? null,
      vaccine_name: body.vaccineName,
      administered_by: user.sub,
      next_due_at: body.nextDueAt ? new Date(body.nextDueAt) : null,
      batch_number: body.batchNumber ?? null,
      notes: body.notes ?? null,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return c.json({ vaccination: record }, 201);
});

veterinaryRoutes.get('/surveillance', async (c) => {
  const db = c.get('db');
  const rows = await db
    .selectFrom('disease_reports')
    .select(['status_level', 'severity'])
    .execute();

  const summary = {
    farmer_reported: 0,
    suspected: 0,
    vet_assessed: 0,
    officially_confirmed: 0,
    resolved: 0,
  };
  for (const r of rows) {
    if (r.status_level in summary) {
      summary[r.status_level as keyof typeof summary] += 1;
    }
  }
  return c.json({ surveillance: summary, totalReports: rows.length });
});
