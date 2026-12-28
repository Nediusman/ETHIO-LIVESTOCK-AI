# ETHIO LIVESTOCK AI — Staging Deployment Report

**Date:** 2026-12-28  
**Deployment Status:** **STOPPED AT CONFIGURATION BOUNDARY (Credentials & Cloudflare Resource IDs Required)**

---

## 1. Environment Inspection Results
- **Wrangler CLI**: Not installed globally (`npx --no-install wrangler` exited with missing package).
- **Cloudflare Credentials**: `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` are not present in the environment (`NO_CLOUDFLARE_ENV_VARS`).
- **Prepared Configurations**:
  - [apps/api/wrangler.toml](file:///home/kali/agri/apps/api/wrangler.toml) updated with `[env.staging]` (`ethio-livestock-ai-api-staging`, `CORS_ORIGIN`, Cron trigger `0 2 * * *`, and placeholder blocks for `HYPERDRIVE`, `MEDIA_BUCKET`, and `RATE_LIMIT_KV`).
  - [apps/web/public/_redirects](file:///home/kali/agri/apps/web/public/_redirects) added (`/* /index.html 200`) for Cloudflare Pages SPA routing fallback.

## 2. Exact Owner Steps to Execute Staging Deployment
Run these commands in an authenticated terminal where `CLOUDFLARE_API_TOKEN` (or `npx wrangler login`) and your staging PostgreSQL URL are available:

```bash
# 1. Authenticate Wrangler
npx wrangler login

# 2. Provision Cloudflare Staging Resources (record the returned IDs)
npx wrangler hyperdrive create ethio-staging-db --connection-string="postgresql://<USER>:<PASS>@<HOST>:5432/ethio_livestock_ai_staging"
npx wrangler r2 bucket create ethio-livestock-media-staging
npx wrangler kv namespace create RATE_LIMIT_KV --env staging

# 3. Uncomment and paste the Hyperdrive ID and KV ID into apps/api/wrangler.toml under [env.staging]

# 4. Run database migrations & seeds on staging PostgreSQL
DATABASE_URL="postgresql://<USER>:<PASS>@<HOST>:5432/ethio_livestock_ai_staging" npm run db:migrate
DATABASE_URL="postgresql://<USER>:<PASS>@<HOST>:5432/ethio_livestock_ai_staging" npm run db:seed

# 5. Set Worker secrets for staging
cd apps/api
npx wrangler secret put JWT_SECRET --env staging
npx wrangler secret put SIGNING_PRIVATE_KEY_JWK --env staging
npx wrangler secret put SIGNING_PUBLIC_KEY_JWK --env staging

# 6. Deploy Staging API Worker
npx wrangler deploy --env staging

# 7. Build & Deploy Staging Frontend to Cloudflare Pages
cd ../web
VITE_API_BASE_URL="https://ethio-livestock-ai-api-staging.<your-subdomain>.workers.dev" npm run build
npx wrangler pages deploy dist --project-name=ethio-livestock-ai-staging
```

## 3. Live Staging Verification Checklist (Run After Step 7)
Once deployed, verify against the live staging URLs:
1. `GET /health` returns `{ "status": "ok" }`.
2. User registration, login, and `/api/v1/auth/logout` session revocation.
3. Farm creation & 6-species livestock registration.
4. `POST /api/v1/media/upload` + `GET /api/v1/media/:ownerId/:fileName` + cross-tenant `403` check.
5. Credit Passport issuance (`SIGNING_PRIVATE_KEY_JWK` active) + public QR verification + revocation.
6. Financial transactions, invoices, and `.csv`/`.xls`/`.pdf` exports.
7. Offline sync `/api/v1/sync/batch`.
8. `wrangler triggers deploy` / Cron `0 2 * * *` log inspection via `npx wrangler tail --env staging`.
9. Notification delivery & Government geographic analytics (`/api/v1/admin/analytics`).

## 4. Pilot Recommendation
**Do not begin the Ethiopian pilot until** the staging deployment above is executed and items 1–9 are verified on the live staging URLs.
