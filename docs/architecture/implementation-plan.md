# ETHIO LIVESTOCK AI — Technical Implementation Plan, Phases & Risk Assessment

## 1. Technical Implementation Plan
- **Monorepo Tooling**: npm workspaces with TypeScript project references / `tsx` / `vite` / `vitest`.
- **Database Layer**: PostgreSQL 16+ with Kysely (`kysely`), versioned SQL migrations in `packages/database/src/migrations`, and deterministic seed scripts for Ethiopian geography, 14 roles, 6 species, and Ethiopian breed catalogs.
- **API Layer**: Hono (`hono`) running on both Node.js (local/tests) and Cloudflare Workers (`wrangler.toml`), with Zod (`@hono/zod-validator`), JWT/session cookie auth, RBAC & tenant-isolation middleware, rate limiting, and OpenAPI JSON generation.
- **Cryptography**: Pure Web Crypto API (`crypto.subtle`) Ed25519 signing/verification and SHA-256 hashing over RFC 8785-style canonical JSON, ensuring zero native-addon issues in Cloudflare Workers.
- **Frontend & PWA**: React 19 + Vite + Tailwind CSS v4 + Lucide React + TanStack Query + React Hook Form + i18next + Dexie.js + custom Service Worker (`sw.js`) & `manifest.webmanifest`.

## 2. Development Phases
1. **Phase 1 — Foundation**: Monorepo setup, `shared` (Ethiopian calendar, geography, breeds, ETB), `validation`, `translations` (7 languages × 13 namespaces), `crypto` (Ed25519).
2. **Phase 2 — Database & Auth**: PostgreSQL schema & migrations (all 10 table groups), seeders, auth (register, login, sessions, 14 roles, RBAC, tenant isolation).
3. **Phase 3 — Core Agriculture**: Farm management, 6-species livestock (cattle, goats, sheep, poultry, aquaculture, beekeeping), batches, events, feeding, production.
4. **Phase 4 — Health & AI**: Veterinary workflow (vet verification, consultations, clinical diagnosis gating, vaccinations, disease surveillance), AI engine (provider adapter, forecasting with uncertainty, early-warning, recommendations).
5. **Phase 5 — Finance & Credit Passport**: Decimal-safe ETB ledger, invoices, P&L, exports, Credit Passport generation, Ed25519 signing, QR public verification, consent & revocation.
6. **Phase 6 — Ecosystem & Offline PWA**: Marketplace, extension worker field visits, government hierarchical dashboards, climate adapter, IoT telemetry & alerts, notifications, Dexie.js offline queue & conflict resolution.
7. **Phase 7 — Verification & Deployment**: Vitest unit/integration/property tests (fast-check), Playwright E2E, security & tenant-isolation tests, Cloudflare `wrangler.toml` & deployment docs, full user/admin/vet/extension guides.

## 3. Risk Assessment & Mitigations
| Risk | Impact | Mitigation |
|---|---|---|
| **Rural offline conflicts on financial/clinical data** | Data corruption or silent overwrites | Idempotency keys + version checks; never silently overwrite financial/clinical records — flag `sync_conflicts` for manual resolution. |
| **Private key exposure in Credit Passport** | Forged credit passports | Ed25519 private keys stored only in Cloudflare Secrets / env vars (`SIGNING_PRIVATE_KEY_JWK`); public keys served via `/api/v1/verification/keys`. |
| **Cross-tenant data leakage** | Privacy breach | Mandatory `tenantScope` middleware enforcing `owner_id` / `farm_id` / geographic jurisdiction on every query. |
| **Unverified disease outbreaks causing panic** | Economic harm | Strict status separation: `farmer_reported` → `suspected` → `vet_assessed` → `officially_confirmed`. |
| **AI hallucinating veterinary diagnoses** | Animal harm | Mandatory safety disclaimers, provider abstraction, and vet-only clinical approval gates. |
| **RTL & Ethiopic script layout breakage** | Unusable UI for `ar`, `am`, `ti` | `dir="rtl"` switching for Arabic, Noto Sans Ethiopic font stack, and automated translation completeness checks. |
