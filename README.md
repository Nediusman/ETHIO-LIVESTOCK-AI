<div align="center">

# 🇪🇹 ETHIO LIVESTOCK AI

**Multilingual, Offline-First Livestock Intelligence, Veterinary, Financial & Credit Passport Ecosystem for Ethiopia**

[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Hono](https://img.shields.io/badge/Hono-Cloudflare%20Workers-E36002?logo=cloudflare&logoColor=white)](https://hono.dev/)
[![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16%20%2B%20Kysely-4169E1?logo=postgresql&logoColor=white)](https://kysely.dev/)
[![PWA + Capacitor](https://img.shields.io/badge/Mobile-PWA%20%2B%20Android%20%2B%20iOS-166534)](docs/deployment/mobile-ios-android.md)
[![Vitest](https://img.shields.io/badge/Vitest-45%2F45%20Passing-6E9F18?logo=vitest&logoColor=white)](docs/PHASE_6_TEST_REPORT.md)
[![Playwright](https://img.shields.io/badge/Playwright-6%2F6%20E2E%20Passing-2EAD33?logo=playwright&logoColor=white)](tests/e2e/ethio-livestock.spec.ts)

*Empowering Ethiopian smallholder farmers, pastoralists, cooperatives, veterinarians, extension workers, traders, and financial institutions with offline-first digital records and cryptographically verifiable agricultural credit.*

</div>

---

## ✨ Core Innovations

| Pillar | Capabilities |
|---|---|
| 🌍 **7 Ethiopian Languages + RTL** | Full `i18next` localization across **13 namespaces** in English (`en`), Afaan Oromoo (`om`), Amharic (`am` / አማርኛ), Somali (`so`), Afar (`aa`), Tigrinya (`ti` / ትግርኛ), and Arabic (`ar` / العربية with automatic `dir="rtl"`), plus **Ethiopian Calendar (`EC` ↔ `GC`)** & **14 Ethiopian Regions**. |
| 🐄 **Six Livestock Species** | Dedicated registration, batch/flock/pond/hive tracking, breeding & offspring, mortality, transfers, ownership history, and chronological lifecycle timelines for **Cattle, Goats, Sheep, Poultry, Aquaculture, and Beekeeping**. |
| 🩺 **Veterinary & Disease Surveillance** | Veterinarian credential verification (admin-approved), consultation requests, vet-only clinical diagnoses, treatments & prescriptions, appointment conflict checking, NVI Ethiopia vaccination schedules, and 4-tier disease surveillance. |
| 🤖 **AI & Multi-Engine Search** | Context-aware 7-language AI assistant with mandatory non-diagnostic disclaimers, linear-trend forecasting with `< 3` point guardrails, disease risk indicators, and live parallel search across **OpenAlex, Europe PMC, Wikipedia, DuckDuckGo, and the Ethiopian Breed & NVI Catalog**. |
| 💳 **Ed25519 Credit Passport** | Flagship financial inclusion report signed with **Canonical JSON + SHA-256 + Ed25519**, explicit farmer consent, bank/MFI sharing & withdrawal, revocation, tamper detection, and privacy-preserving public QR verification. |
| 💰 **Decimal-Safe ETB Finance** | Integer minor-unit (santim) accounting, idempotent transactions, category budgets (actual vs. planned), invoices with partial/full payments, and **CSV, Excel (`.xls`), and PDF (`.pdf`)** exports. |
| 📡 **IoT, Climate & Gov Analytics** | Device API-key auth with replay protection, threshold alerts, Open-Meteo climate insights & Cron alerts, Extension Worker GPS visits/trainings, and tiered Government Analytics with `< 5` small-group privacy suppression. |
| 📴 **Offline-First PWA & Native Mobile** | Service Worker app-shell caching, user-isolated **Dexie.js (IndexedDB)** queue, idempotent `/api/v1/sync/batch`, conflict detection & resolution UI, plus **Capacitor Android & iOS** native projects. |

---

## 🏗️ System Architecture

```mermaid
flowchart LR
    Web["React 19 + Tailwind v4 PWA<br/>(Capacitor Android / iOS)"] <-->|"Offline Queue (Dexie.js)<br/>+ HTTPS REST"| API["Hono API<br/>(Cloudflare Workers / Node)"]
    API --> PG[("PostgreSQL 16 + Kysely<br/>(Hyperdrive in Prod)")]
    API --> KV["Cloudflare KV<br/>(Rate Limiting)"]
    API --> R2["Cloudflare R2<br/>(Media Storage)"]
    API --> Ext["OpenAlex · Europe PMC · Wikipedia<br/>DuckDuckGo · Open-Meteo · LLM"]
```

---

## 🗂️ Monorepo Structure

```text
ethio-livestock-ai/
├── apps/
│   ├── api/                  # Hono REST API, Cloudflare Worker entry, wrangler.toml
│   └── web/                  # React 19 + Vite PWA + Capacitor (android/ & ios/)
├── packages/
│   ├── shared/               # Ethiopian Calendar, 14 Regions, 27 Breeds, NVI Vaccines, ETB math
│   ├── validation/           # Shared Zod schemas
│   ├── crypto/               # Canonical JSON, SHA-256, Web Crypto Ed25519 sign/verify
│   ├── translations/         # 7 languages x 13 namespaces + completeness checker
│   ├── database/             # Kysely schema types, 5 SQL migrations, Ethiopian seeders
│   ├── offline-sync/         # Dexie.js IndexedDB queue, priority ordering & user isolation
│   └── ai-engine/            # Provider-abstracted AI, forecasting, risk & recommendations
├── tests/
│   ├── unit/                 # Fast-check property, crypto, calendar & i18n unit tests
│   ├── integration/          # Real PostgreSQL API, RBAC, security, R2 & sync tests
│   └── e2e/                  # Playwright Chromium browser E2E journeys
└── docs/                     # Architecture, ER diagram, Security, Backup, Pilot & Phase reports
```

---

## 🚀 Quick Start (Local Development)

### Prerequisites
- **Node.js `>= 22`** and **Docker** (for PostgreSQL 16)

### 1. Start PostgreSQL & Configure Environment
```bash
docker compose up -d
cp .env.example .env
```

### 2. Install, Migrate & Seed Ethiopian Data
```bash
npm install
npm run build:packages
DATABASE_URL="postgresql://ethio:ethio_dev_password@localhost:5433/ethio_livestock_ai" npm run db:migrate
DATABASE_URL="postgresql://ethio:ethio_dev_password@localhost:5433/ethio_livestock_ai" npm run db:seed
```

### 3. Run API & Web PWA
```bash
npm run dev:api   # Hono API on http://localhost:8787
npm run dev:web   # React PWA on http://localhost:5173
```

---

## 🧪 Verification & Quality Checks

| Command | Purpose |
|---|---|
| `npm run typecheck` | TypeScript strict check across all 7 packages, `apps/api`, and `apps/web` |
| `npm run lint` | ESLint v9 + TypeScript + React Hooks check |
| `npm run i18n:check` | Verifies 100% key completeness across 7 languages × 13 namespaces |
| `npm run build` | Builds all packages, API, and code-split Vite PWA bundle |
| `npm test` | Runs Vitest unit, property-based (`fast-check`), and PostgreSQL integration tests |
| `npm run test:e2e` | Runs Playwright Chromium E2E tests (including offline mode & RTL) |

---

## 📱 Mobile & Cloudflare Deployment
- **Android & iOS (Capacitor)**: Run `npm run build && npm run mobile:sync`, then `npm run mobile:android` (Android Studio) or `npm run mobile:ios` (macOS Xcode). See [Mobile Build Guide](docs/deployment/mobile-ios-android.md).
- **Cloudflare Staging & Production**: See [Staging Deployment Report](docs/STAGING_DEPLOYMENT_REPORT.md) and [Cloudflare Deployment Guide](docs/deployment/cloudflare-deployment.md).

---

## 📚 Documentation Index
- [System Architecture](docs/architecture/system-architecture.md) · [Database ER Diagram](docs/database/er-diagram.md) · [API Documentation](docs/API_DOCUMENTATION.md)
- [Security & Privacy](docs/SECURITY_AND_PRIVACY.md) · [Backup & Recovery](docs/BACKUP_AND_RECOVERY.md) · [Environment Variables](docs/ENVIRONMENT_VARIABLES.md)
- [Ethiopian Pilot Plan](docs/ETHIO_LIVESTOCK_PILOT_PLAN.md) · [Phase 7 Final Completion Report](docs/PHASE_7_FINAL_COMPLETION_REPORT.md)
