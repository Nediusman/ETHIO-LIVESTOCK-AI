import { createDbFromConnectionString } from '@ethio/database';
import { createApiApp } from './app.js';

interface WorkerEnv {
  HYPERDRIVE?: { connectionString: string };
  DATABASE_URL?: string;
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
    });
    return app.fetch(request);
  },
};
