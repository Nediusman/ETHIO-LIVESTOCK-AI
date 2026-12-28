import { createDbFromConnectionString } from '@ethio/database';
import { createApiApp } from './app.js';
import { runScheduledClimateAlerts } from './routes/gov-extension-climate.js';
import type { RateLimitKvNamespace } from './middleware/rate-limit.js';
import type { R2BucketLike } from './routes/media.js';

interface WorkerEnv {
  HYPERDRIVE?: { connectionString: string };
  DATABASE_URL?: string;
  RATE_LIMIT_KV?: RateLimitKvNamespace;
  MEDIA_BUCKET?: R2BucketLike;
  JWT_SECRET: string;
  CORS_ORIGIN?: string;
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const connStr = env.HYPERDRIVE?.connectionString ?? env.DATABASE_URL;
    if (!connStr) {
      return new Response(JSON.stringify({ error: 'Database binding not configured' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    const db = createDbFromConnectionString(connStr);
    const app = createApiApp({
      getDb: () => db,
      jwtSecret: env.JWT_SECRET,
      corsOrigin: env.CORS_ORIGIN,
      getRateLimitKv: () => env.RATE_LIMIT_KV,
      getMediaBucket: () => env.MEDIA_BUCKET,
    });
    return app.fetch(request);
  },

  async scheduled(_event: unknown, env: WorkerEnv): Promise<void> {
    const connStr = env.HYPERDRIVE?.connectionString ?? env.DATABASE_URL;
    if (!connStr) return;
    const db = createDbFromConnectionString(connStr);
    try {
      await runScheduledClimateAlerts(db);
    } finally {
      await db.destroy();
    }
  },
};
