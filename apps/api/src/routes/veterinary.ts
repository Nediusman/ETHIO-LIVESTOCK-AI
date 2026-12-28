import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import {
  createAppointmentSchema,
  createHealthConcernSchema,
  createVaccinationCampaignSchema,
  registerVetProfileSchema,
  updateAppointmentSchema,
  verifyVetProfileSchema,
  vetDiagnosisSchema,
} from '@ethio/validation';
import { authMiddleware, requireRole, type AppEnv } from '../middleware/auth.js';

export const veterinaryRoutes = new Hono<AppEnv>();

veterinaryRoutes.use('*', authMiddleware);

// Vet Dashboard (real DB counts)
veterinaryRoutes.get('/dashboard', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const isVetOrAdmin = user.roles.some((r) =>
    ['veterinarian', 'super_admin', 'federal_admin', 'regional_admin'].includes(r)
  );

  const [farmsCount, pendingReviews, activeTreatments, upcomingAppointments, vaccinationsCount] =
    await Promise.all([
      db
        .selectFrom('farms')
        .select(db.fn.countAll().as('c'))
        .$if(!isVetOrAdmin, (qb) => qb.where('owner_id', '=', user.sub))
        .executeTakeFirst(),
      db
        .selectFrom('disease_reports')
        .select(db.fn.countAll().as('c'))
        .where('status_level', 'in', ['farmer_reported', 'suspected'])
        .$if(!isVetOrAdmin, (qb) => qb.where('owner_id', '=', user.sub))
        .executeTakeFirst(),
      db
        .selectFrom('treatments')
        .select(db.fn.countAll().as('c'))
        .where('status', '=', 'active')
        .$if(!isVetOrAdmin, (qb) => qb.where('veterinarian_id', '=', user.sub))
        .executeTakeFirst(),
      db
        .selectFrom('appointments')
        .select(db.fn.countAll().as('c'))
        .where('status', 'in', ['requested', 'confirmed', 'rescheduled'])
        .$if(!isVetOrAdmin, (qb) => qb.where('farmer_id', '=', user.sub))
        .executeTakeFirst(),
      db
        .selectFrom('vaccinations')
        .select(db.fn.countAll().as('c'))
        .$if(!isVetOrAdmin, (qb) => qb.where('owner_id', '=', user.sub))
        .executeTakeFirst(),
    ]);

  return c.json({
    dashboard: {
      totalFarms: Number(farmsCount?.c ?? 0),
      pendingDiagnosisReviews: Number(pendingReviews?.c ?? 0),
      activeTreatments: Number(activeTreatments?.c ?? 0),
      upcomingAppointments: Number(upcomingAppointments?.c ?? 0),
      vaccinationsLogged: Number(vaccinationsCount?.c ?? 0),
    },
  });
});

// Veterinary Profiles & Credential Verification
veterinaryRoutes.get('/profiles', async (c) => {
  const db = c.get('db');
  const profiles = await db
    .selectFrom('veterinary_profiles')
    .innerJoin('users', 'users.id', 'veterinary_profiles.user_id')
    .select([
      'veterinary_profiles.id',
      'veterinary_profiles.user_id',
      'users.full_name',
      'veterinary_profiles.license_number',
      'veterinary_profiles.specialization',
      'veterinary_profiles.verification_status',
      'veterinary_profiles.verified_at',
    ])
    .orderBy('veterinary_profiles.created_at', 'desc')
    .execute();
  return c.json({ profiles });
});

veterinaryRoutes.post(
  '/profiles',
  requireRole('veterinarian'),
  zValidator('json', registerVetProfileSchema),
  async (c) => {
    const db = c.get('db');
    const user = c.get('user')!;
    const body = c.req.valid('json');

    const existing = await db
      .selectFrom('veterinary_profiles')
      .select('id')
      .where('user_id', '=', user.sub)
      .executeTakeFirst();
    if (existing) {
      return c.json({ error: 'Veterinary profile already exists' }, 409);
    }

    const profile = await db
      .insertInto('veterinary_profiles')
      .values({
        user_id: user.sub,
        license_number: body.licenseNumber,
        specialization: body.specialization ?? null,
        verification_status: 'pending',
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return c.json({ profile }, 201);
  }
);

veterinaryRoutes.post(
  '/profiles/:id/verify',
  requireRole('federal_admin', 'regional_admin', 'super_admin'),
  zValidator('json', verifyVetProfileSchema),
  async (c) => {
    const db = c.get('db');
    const admin = c.get('user')!;
    const body = c.req.valid('json');

    const updated = await db
      .updateTable('veterinary_profiles')
      .set({
        verification_status: body.status,
        verified_by: admin.sub,
        verified_at: new Date(),
      })
      .where('id', '=', c.req.param('id'))
      .returningAll()
      .executeTakeFirst();

    if (!updated) return c.json({ error: 'Veterinary profile not found' }, 404);
    return c.json({ profile: updated });
  }
);

// Health Concerns & Clinical Diagnosis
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

    const result = await db.transaction().execute(async (trx) => {
      const updated = await trx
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

      if (!updated) return null;

      const treatment = await trx
        .insertInto('treatments')
        .values({
          disease_report_id: updated.id,
          farm_id: updated.farm_id,
          veterinarian_id: user.sub,
          treatment_plan: body.treatmentPlan,
          status: 'active',
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      for (const med of body.medications) {
        await trx
          .insertInto('prescriptions')
          .values({
            treatment_id: treatment.id,
            medication_name: med.name,
            dosage: med.dosage,
            duration_days: med.durationDays,
          })
          .execute();
      }

      return { report: updated, treatment };
    });

    if (!result) return c.json({ error: 'Disease report not found' }, 404);
    return c.json(result);
  }
);

// Appointments (with overlap conflict detection)
veterinaryRoutes.get('/appointments', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const appointments = await db
    .selectFrom('appointments')
    .selectAll()
    .where((eb) => eb.or([eb('farmer_id', '=', user.sub), eb('veterinarian_id', '=', user.sub)]))
    .orderBy('scheduled_at', 'asc')
    .execute();
  return c.json({ appointments });
});

veterinaryRoutes.post('/appointments', zValidator('json', createAppointmentSchema), async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = c.req.valid('json');

  const farm = await db.selectFrom('farms').select(['id', 'owner_id']).where('id', '=', body.farmId).executeTakeFirst();
  if (!farm) return c.json({ error: 'Farm not found' }, 404);
  if (farm.owner_id !== user.sub) return c.json({ error: 'Forbidden' }, 403);

  const requestedStart = new Date(body.scheduledAt);
  const requestedEnd = new Date(requestedStart.getTime() + body.durationMinutes * 60_000);

  const existingVetAppts = await db
    .selectFrom('appointments')
    .select(['id', 'scheduled_at', 'duration_minutes'])
    .where('veterinarian_id', '=', body.veterinarianId)
    .where('status', 'in', ['requested', 'confirmed', 'rescheduled'])
    .execute();

  const conflict = existingVetAppts.some((a) => {
    const start = new Date(a.scheduled_at).getTime();
    const end = start + a.duration_minutes * 60_000;
    return requestedStart.getTime() < end && requestedEnd.getTime() > start;
  });

  if (conflict) {
    return c.json({ error: 'Veterinarian has a conflicting appointment at this time' }, 409);
  }

  const appointment = await db
    .insertInto('appointments')
    .values({
      farm_id: body.farmId,
      farmer_id: user.sub,
      veterinarian_id: body.veterinarianId,
      animal_id: body.animalId ?? null,
      scheduled_at: requestedStart,
      duration_minutes: body.durationMinutes,
      reason: body.reason,
      status: 'requested',
      notes: body.notes ?? null,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return c.json({ appointment }, 201);
});

veterinaryRoutes.patch('/appointments/:id', zValidator('json', updateAppointmentSchema), async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = c.req.valid('json');
  const id = c.req.param('id') ?? '';

  const appt = await db.selectFrom('appointments').selectAll().where('id', '=', id).executeTakeFirst();
  if (!appt) return c.json({ error: 'Appointment not found' }, 404);
  if (appt.farmer_id !== user.sub && appt.veterinarian_id !== user.sub) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  const updated = await db
    .updateTable('appointments')
    .set({
      status: body.status,
      scheduled_at: body.scheduledAt ? new Date(body.scheduledAt) : appt.scheduled_at,
      notes: body.notes !== undefined ? body.notes : appt.notes,
      updated_at: new Date(),
    })
    .where('id', '=', id)
    .returningAll()
    .executeTakeFirstOrThrow();

  return c.json({ appointment: updated });
});

// Vaccinations & Campaigns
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

veterinaryRoutes.get('/campaigns', async (c) => {
  const db = c.get('db');
  const campaigns = await db
    .selectFrom('vaccination_campaigns')
    .selectAll()
    .orderBy('start_date', 'desc')
    .execute();
  return c.json({ campaigns });
});

veterinaryRoutes.post(
  '/campaigns',
  requireRole('veterinarian', 'extension_worker', 'woreda_admin', 'regional_admin', 'federal_admin'),
  zValidator('json', createVaccinationCampaignSchema),
  async (c) => {
    const db = c.get('db');
    const user = c.get('user')!;
    const body = c.req.valid('json');

    const campaign = await db
      .insertInto('vaccination_campaigns')
      .values({
        created_by: user.sub,
        title: body.title,
        species_code: body.species,
        vaccine_name: body.vaccineName,
        region_name: body.regionName ?? null,
        target_count: body.targetCount,
        administered_count: 0,
        start_date: body.startDate ? new Date(body.startDate) : new Date(),
        end_date: body.endDate ? new Date(body.endDate) : null,
        status: 'active',
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return c.json({ campaign }, 201);
  }
);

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
