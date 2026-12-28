import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { Kysely } from 'kysely';
import type { Database } from '@ethio/database';
import { rateLimit, type AppEnv } from './middleware/auth.js';
import { authRoutes } from './routes/auth.js';
import { geographyRoutes } from './routes/geography.js';
import { farmRoutes } from './routes/farms.js';
import { livestockRoutes } from './routes/livestock.js';
import { veterinaryRoutes } from './routes/veterinary.js';
import { financeRoutes } from './routes/finance.js';
import { creditPassportRoutes, verificationRoutes } from './routes/credit-passport.js';
import { aiRoutes } from './routes/ai.js';
import { ecosystemRoutes } from './routes/ecosystem.js';
import { searchRoutes } from './routes/search.js';

export function createApiApp(options: {
  getDb: (c: unknown) => Kysely<Database>;
  jwtSecret: string;
  corsOrigin?: string;
}) {
  const app = new Hono<AppEnv>();

  app.use('*', async (c, next) => {
    c.set('db', options.getDb(c));
    c.set('jwtSecret', options.jwtSecret);
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('X-Frame-Options', 'DENY');
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    await next();
  });

  app.use(
    '/api/*',
    cors({
      origin: options.corsOrigin ?? 'http://localhost:5173',
      credentials: true,
    })
  );

  app.use('/api/v1/auth/*', rateLimit(30, 60_000));

  app.get('/health', (c) =>
    c.json({
      service: 'ethio-livestock-ai-api',
      status: 'ok',
      timestamp: new Date().toISOString(),
    })
  );

  app.get('/api/v1/openapi.json', (c) =>
    c.json({
      openapi: '3.1.0',
      info: {
        title: 'ETHIO LIVESTOCK AI API',
        version: '1.0.0',
        description: 'Multilingual, offline-first Ethiopian livestock, veterinary, finance, and Credit Passport API.',
      },
      paths: {
        '/health': { get: { summary: 'Health check' } },
        '/api/v1/auth/register': { post: { summary: 'Register user account' } },
        '/api/v1/auth/login': { post: { summary: 'Sign in' } },
        '/api/v1/farms': { get: { summary: 'List user farms' }, post: { summary: 'Register farm' } },
        '/api/v1/livestock/animals': { get: { summary: 'List animals' }, post: { summary: 'Register animal' } },
        '/api/v1/veterinary/concerns': { get: { summary: 'List health concerns' }, post: { summary: 'Report health concern' } },
        '/api/v1/veterinary/diagnose': { post: { summary: 'Vet clinical diagnosis (vet-only)' } },
        '/api/v1/finance/transactions': { get: { summary: 'List transactions' }, post: { summary: 'Record transaction' } },
        '/api/v1/credit-passports/issue': { post: { summary: 'Issue Ed25519-signed Credit Passport' } },
        '/api/v1/verification/passport/{code}': { get: { summary: 'Public QR Credit Passport verification' } },
        '/api/v1/sync/batch': { post: { summary: 'Idempotent offline sync batch' } },
      },
    })
  );

  app.route('/api/v1/auth', authRoutes);
  app.route('/api/v1/geography', geographyRoutes);
  app.route('/api/v1/farms', farmRoutes);
  app.route('/api/v1/livestock', livestockRoutes);
  app.route('/api/v1/veterinary', veterinaryRoutes);
  app.route('/api/v1/finance', financeRoutes);
  app.route('/api/v1/credit-passports', creditPassportRoutes);
  app.route('/api/v1/verification', verificationRoutes);
  app.route('/api/v1/ai', aiRoutes);
  app.route('/api/v1/search', searchRoutes);
  app.route('/api/v1', ecosystemRoutes);

  app.onError((err, c) => {
    console.error('Unhandled API error:', err);
    return c.json({ error: 'Internal server error' }, 500);
  });

  return app;
}
