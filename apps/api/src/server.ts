import { serve } from '@hono/node-server';
import { createDbFromConnectionString } from '@ethio/database';
import { createApiApp } from './app.js';

const connectionString =
  process.env.DATABASE_URL ?? 'postgresql://ethio:ethio_dev_password@localhost:5432/ethio_livestock_ai';
const jwtSecret = process.env.JWT_SECRET ?? 'dev-secret-change-me-in-production-32chars';
const port = Number(process.env.PORT ?? 8787);

const db = createDbFromConnectionString(connectionString);

const app = createApiApp({
  getDb: () => db,
  jwtSecret,
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
});

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`ETHIO LIVESTOCK AI API listening on http://localhost:${info.port}`);
});
