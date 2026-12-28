# ETHIO LIVESTOCK AI — System Architecture

## 1. High-Level Architecture
ETHIO LIVESTOCK AI uses a modular TypeScript monorepo deployed to the Cloudflare ecosystem:
- **Frontend (`apps/web`)**: React 19, TypeScript, Tailwind CSS v4, TanStack Query, React Hook Form + Zod, i18next (7 languages, RTL for `ar`, Ethiopic font support for `am`/`ti`), Dexie.js (IndexedDB) + Service Worker for offline-first operation.
- **API (`apps/api` / Cloudflare Workers)**: Hono-based edge API compatible with Cloudflare Workers (`workerd`) and Node.js (for local dev & integration tests), organized into domain modules with Zod validation, RBAC middleware, rate limiting, and OpenAPI documentation.
- **Database (`packages/database`)**: PostgreSQL accessed via **Kysely** query builder and **Cloudflare Hyperdrive** in production.
- **Storage & Async (`Cloudflare R2`, `KV`, `Queues`, `Cron Triggers`)**: R2 for animal/farm photos & exports, KV for rate limits & session cache, Queues for async notifications & sync fan-out, Cron Triggers for scheduled alerts & model evaluations.

```mermaid
flowchart TB
    subgraph Client["Client PWA (React 19 + TanStack Query + Dexie.js)"]
        UI["Multilingual UI (7 Languages, EC/GC, RTL)"]
        SW["Service Worker (Offline Cache & Background Sync)"]
        IDB["IndexedDB (Dexie.js Mutation Queue)"]
        UI <--> IDB
        UI <--> SW
    end

    subgraph Edge["Cloudflare Workers Edge"]
        API["Hono API Gateway (/api/v1/*)"]
        Auth["Auth & 14-Role RBAC Middleware"]
        Sync["Idempotent Sync Engine"]
        Crypto["Ed25519 Credit Passport Signer"]
        AI["AI Engine (Provider Adapter)"]
        IoT["IoT Telemetry Ingest"]
        API --> Auth
        Auth --> Sync
        Auth --> Crypto
        Auth --> AI
        Auth --> IoT
    end

    subgraph Data["Data & External Services"]
        HD["Cloudflare Hyperdrive"]
        PG[("PostgreSQL 16+ (Kysely)")]
        R2["Cloudflare R2 (Media & Exports)"]
        KV["Cloudflare KV (Sessions & Rate Limits)"]
        ExtAI["External LLM Provider (OpenAI/Gemini/Local)"]
        ExtWeather["Weather & SMS Adapters"]
        HD --> PG
    end

    SW <-->|HTTPS + Idempotency Keys| API
    API --> HD
    API --> R2
    API --> KV
    AI --> ExtAI
    API --> ExtWeather
```

## 2. Monorepo Boundaries
- `packages/shared`: Domain types, Ethiopian Calendar (`EC` ↔ `GC`), Ethiopian geography seed data, Ethiopian breed catalogs, ETB decimal-safe money helpers.
- `packages/validation`: Shared Zod schemas for API requests, forms, and offline mutations.
- `packages/crypto`: Canonical JSON serialization, SHA-256 hashing, Ed25519 key generation/signing/verification using Web Crypto API (works identically in Cloudflare Workers, Node 24, and browsers for public verification).
- `packages/database`: Kysely schema types, SQL migrations, seeders, and tenant-scoped data access helpers.
- `packages/translations`: i18next configuration, 7 language packs × 13 namespaces, and automated translation completeness validator.
- `packages/offline-sync`: Dexie.js schema, offline mutation queue, retry scheduler, conflict detector, and server-side idempotency handler.
- `packages/ai-engine`: Provider-agnostic AI assistant, forecasting engine (linear/seasonal with insufficient-data guards), disease early-warning classifier, and recommendation engine.
- `apps/api`: Modular REST API with all `/api/*` endpoints, middleware, and OpenAPI schema.
- `apps/web`: Responsive agricultural PWA with role-based portals (Farmer, Veterinarian, Extension Worker, Admin, Financial Officer, IoT Admin, Public QR Verification).
