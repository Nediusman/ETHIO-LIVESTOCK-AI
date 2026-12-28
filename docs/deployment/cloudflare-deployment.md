# ETHIO LIVESTOCK AI — Cloudflare Deployment Guide

## 1. Cloudflare Ecosystem Architecture
- **API**: Cloudflare Workers (`apps/api/wrangler.toml`) running Hono with `nodejs_compat`.
- **Database**: PostgreSQL 16+ connected via **Cloudflare Hyperdrive** (`HYPERDRIVE` binding).
- **Frontend PWA**: Static/SSR assets deployed to Cloudflare Pages / Workers Assets (`apps/web/dist`).
- **Media & Exports**: Cloudflare R2 (`MEDIA_BUCKET`) for animal/farm photos and PDF/CSV exports.
- **Rate Limiting & Sessions**: Cloudflare KV (`RATE_LIMIT_KV`).
- **Scheduled Jobs**: Cloudflare Cron Triggers (`0 2 * * *`) for vaccination/expiry checks.

## 2. Environment Secrets (Set via `wrangler secret put`)
- `JWT_SECRET`: 32+ character random secret.
- `SIGNING_PRIVATE_KEY_JWK`: Ed25519 private key JWK JSON.
- `SIGNING_PUBLIC_KEY_JWK`: Ed25519 public key JWK JSON.
- `OPENAI_API_KEY` (optional): Enables external LLM in AI Assistant.

## 3. Deployment Steps
```bash
# 1. Build all packages, API, and Web PWA
npm run build

# 2. Run PostgreSQL migrations & seeds
DATABASE_URL="postgresql://..." npm run db:migrate
DATABASE_URL="postgresql://..." npm run db:seed

# 3. Deploy API Worker
cd apps/api && npx wrangler deploy

# 4. Deploy Web PWA
cd ../web && npx wrangler pages deploy dist --project-name=ethio-livestock-ai
```

## 4. Operational Cost & Plan Notes
- **Workers Free / Paid (\$5/mo)**: Supports Hono API & Cron Triggers; Hyperdrive requires Workers Paid plan.
- **PostgreSQL**: Managed PostgreSQL (Neon, Supabase, RDS, or Cloud SQL) behind Hyperdrive.
