import { Hono } from 'hono';
import {
  OpenAiCompatibleProvider,
  RuleBasedEthiopianAgriProvider,
  forecastProductionSeries,
} from '@ethio/ai-engine';
import type { LivestockSpecies, SupportedLanguage } from '@ethio/shared';
import { authMiddleware, type AppEnv } from '../middleware/auth.js';

export const aiRoutes = new Hono<AppEnv>();

aiRoutes.use('*', authMiddleware);

aiRoutes.post('/ask', async (c) => {
  const body = (await c.req.json()) as {
    question: string;
    language?: SupportedLanguage;
    species?: LivestockSpecies;
    farmContext?: string;
  };
  if (!body.question || body.question.trim().length < 2) {
    return c.json({ error: 'Question is required' }, 400);
  }

  const apiKey = process.env.OPENAI_API_KEY;
  const provider =
    process.env.AI_PROVIDER === 'openai' && apiKey
      ? new OpenAiCompatibleProvider(apiKey)
      : new RuleBasedEthiopianAgriProvider();

  const response = await provider.ask({
    question: body.question.trim(),
    language: body.language ?? 'en',
    species: body.species,
    farmContext: body.farmContext,
  });

  return c.json(response);
});

aiRoutes.get('/forecast', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const productType = c.req.query('productType') ?? 'milk_liters';
  const days = Math.min(365, Math.max(7, Number(c.req.query('days') ?? 30)));

  const rows = await db
    .selectFrom('production_records')
    .select(['recorded_at', 'quantity'])
    .where('owner_id', '=', user.sub)
    .where('product_type', '=', productType)
    .orderBy('recorded_at', 'asc')
    .execute();

  const forecast = forecastProductionSeries(
    rows.map((r) => ({
      timestamp: new Date(r.recorded_at).toISOString(),
      value: Number(r.quantity),
    })),
    days
  );

  return c.json({ productType, forecast });
});
