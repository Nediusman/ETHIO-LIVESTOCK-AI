import { Hono } from 'hono';
import {
  OpenAiCompatibleProvider,
  RuleBasedEthiopianAgriProvider,
  SPEECH_CAPABILITY_MATRIX,
  assessDiseaseRisk,
  forecastProductionSeries,
  generateFarmRecommendations,
  observeLivestockImage,
} from '@ethio/ai-engine';
import { fromMinorUnits, type LivestockSpecies, type SupportedLanguage } from '@ethio/shared';
import { authMiddleware, type AppEnv } from '../middleware/auth.js';

export const aiRoutes = new Hono<AppEnv>();

aiRoutes.use('*', authMiddleware);

aiRoutes.post('/ask', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = (await c.req.json()) as {
    question: string;
    language?: SupportedLanguage;
    species?: LivestockSpecies;
    farmId?: string;
  };
  if (!body.question || body.question.trim().length < 2) {
    return c.json({ error: 'Question is required' }, 400);
  }

  // Permission-aware farm context (strictly scoped to user's own records)
  const [farms, animals] = await Promise.all([
    db.selectFrom('farms').select(['name', 'farm_type']).where('owner_id', '=', user.sub).execute(),
    db.selectFrom('animals').select(['species_code']).where('owner_id', '=', user.sub).where('status', '=', 'active').execute(),
  ]);

  const farmContext = `User owns ${farms.length} farm(s) (${farms.map((f) => `${f.name}:${f.farm_type}`).join(', ') || 'none'}) and ${animals.length} active animals.`;

  const apiKey = process.env.OPENAI_API_KEY;
  const provider =
    process.env.AI_PROVIDER === 'openai' && apiKey
      ? new OpenAiCompatibleProvider(apiKey)
      : new RuleBasedEthiopianAgriProvider();

  let response;
  try {
    response = await provider.ask({
      question: body.question.trim(),
      language: body.language ?? 'en',
      species: body.species,
      farmContext,
    });
  } catch {
    // Graceful fallback to local knowledge engine if external AI provider fails
    response = await new RuleBasedEthiopianAgriProvider().ask({
      question: body.question.trim(),
      language: body.language ?? 'en',
      species: body.species,
      farmContext,
    });
  }

  await db
    .insertInto('ai_interactions')
    .values({
      user_id: user.sub,
      language: response.language,
      species_code: body.species ?? null,
      question: body.question.trim(),
      answer: response.answer,
      provider: response.provider,
      model_version: response.modelVersion,
      disclaimer: response.disclaimer,
    })
    .execute();

  return c.json(response);
});

aiRoutes.get('/history', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const interactions = await db
    .selectFrom('ai_interactions')
    .selectAll()
    .where('user_id', '=', user.sub)
    .orderBy('created_at', 'desc')
    .limit(30)
    .execute();
  return c.json({ interactions });
});

aiRoutes.get('/recommendations', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const farms = await db.selectFrom('farms').select(['id', 'name']).where('owner_id', '=', user.sub).execute();
  if (farms.length === 0) return c.json({ recommendations: [] });

  const farm = farms[0];
  const [animals, feed, water, reports, vaccinations] = await Promise.all([
    db.selectFrom('animals').select(db.fn.countAll().as('c')).where('farm_id', '=', farm.id).where('status', '=', 'active').executeTakeFirst(),
    db.selectFrom('feed_inventory').select(db.fn.sum('quantity_kg').as('total_kg')).where('farm_id', '=', farm.id).executeTakeFirst(),
    db.selectFrom('water_resources').select(db.fn.countAll().as('c')).where('farm_id', '=', farm.id).executeTakeFirst(),
    db.selectFrom('disease_reports').select(db.fn.countAll().as('c')).where('farm_id', '=', farm.id).where('status_level', '!=', 'resolved').executeTakeFirst(),
    db.selectFrom('vaccinations').select(db.fn.countAll().as('c')).where('farm_id', '=', farm.id).executeTakeFirst(),
  ]);

  const recommendations = generateFarmRecommendations({
    farmName: farm.name,
    animalCount: Number(animals?.c ?? 0),
    totalFeedKg: Number(feed?.total_kg ?? 0),
    waterResourceCount: Number(water?.c ?? 0),
    openDiseaseReports: Number(reports?.c ?? 0),
    recentVaccinationCount: Number(vaccinations?.c ?? 0),
  });

  return c.json({ farmName: farm.name, recommendations });
});

aiRoutes.get('/forecast', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const productType = c.req.query('productType') ?? 'milk_liters';
  const days = Math.min(365, Math.max(7, Number(c.req.query('days') ?? 30)));

  let series: Array<{ timestamp: string; value: number }> = [];

  if (productType === 'revenue' || productType === 'expenses') {
    const txType = productType === 'revenue' ? 'income' : 'expense';
    const txRows = await db
      .selectFrom('transactions')
      .select(['occurred_at', 'total_minor'])
      .where('owner_id', '=', user.sub)
      .where('type', '=', txType)
      .orderBy('occurred_at', 'asc')
      .execute();
    series = txRows.map((r) => ({
      timestamp: new Date(r.occurred_at).toISOString(),
      value: fromMinorUnits(Number(r.total_minor)),
    }));
  } else {
    const rows = await db
      .selectFrom('production_records')
      .select(['recorded_at', 'quantity'])
      .where('owner_id', '=', user.sub)
      .where('product_type', '=', productType)
      .orderBy('recorded_at', 'asc')
      .execute();
    series = rows.map((r) => ({
      timestamp: new Date(r.recorded_at).toISOString(),
      value: Number(r.quantity),
    }));
  }

  const forecast = forecastProductionSeries(series, days);

  await db
    .insertInto('prediction_records')
    .values({
      owner_id: user.sub,
      product_type: productType,
      forecast_period_days: forecast.forecastPeriodDays,
      sufficient_data: forecast.sufficientData,
      predicted_value: forecast.predictedValue,
      lower_bound: forecast.lowerBound,
      upper_bound: forecast.upperBound,
      confidence: forecast.confidence,
      model_version: forecast.modelVersion,
      assumptions: JSON.stringify(forecast.assumptions) as unknown as string[],
      limitations: JSON.stringify(forecast.limitations) as unknown as string[],
    })
    .execute();

  return c.json({ productType, observationCount: series.length, forecast });
});

aiRoutes.get('/disease-risk', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const [reports, mortalities] = await Promise.all([
    db.selectFrom('disease_reports').select(['severity', 'status_level']).where('owner_id', '=', user.sub).execute(),
    db.selectFrom('mortality_records').select(['count']).where('owner_id', '=', user.sub).execute(),
  ]);

  const openReportsCount = reports.filter((r) => r.status_level !== 'resolved').length;
  const emergencyReportsCount = reports.filter(
    (r) => r.status_level !== 'resolved' && (r.severity === 'high' || r.severity === 'emergency')
  ).length;
  const recentMortalityCount = mortalities.reduce((s, m) => s + Number(m.count), 0);

  const assessment = assessDiseaseRisk({
    openReportsCount,
    emergencyReportsCount,
    recentMortalityCount,
  });

  return c.json({ assessment });
});

aiRoutes.get('/speech-capabilities', (c) => {
  return c.json({ capabilities: SPEECH_CAPABILITY_MATRIX });
});

aiRoutes.post('/image-observe', async (c) => {
  const body = (await c.req.json()) as { species?: LivestockSpecies; fileName?: string; byteSize?: number };
  if (!body.species || !body.fileName) {
    return c.json({ error: 'species and fileName are required' }, 400);
  }
  const observation = observeLivestockImage({
    species: body.species,
    fileName: body.fileName,
    byteSize: body.byteSize ?? 0,
  });
  return c.json(observation);
});
