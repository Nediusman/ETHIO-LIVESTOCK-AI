# ETHIO LIVESTOCK AI

**Multilingual, Offline-First Ethiopian Livestock Intelligence, Veterinary, Financial & Credit Passport PWA**

## Key Capabilities
- **7 Languages & RTL**: English (`en`), Afaan Oromoo (`om`), Amharic (`am`), Somali (`so`), Afar (`aa`), Tigrinya (`ti`), and Arabic (`ar` with RTL) across 13 translation namespaces.
- **Ethiopian Localization**: Ethiopian Calendar (`EC` ↔ `GC`) conversion, 14 Ethiopian Regions + Zones/Woredas/Kebeles, Ethiopian Birr (`ETB`) decimal-safe arithmetic, and indigenous/commercial breed catalogs.
- **6 Livestock Species**: Cattle, Goats, Sheep, Poultry, Aquaculture, and Beekeeping (individual QR tracking + batch management + production logs).
- **Veterinary & Disease Surveillance**: Farmer symptom reporting, vet-only clinical diagnosis gating, vaccinations, and tiered outbreak surveillance (`farmer_reported` → `suspected` → `vet_assessed` → `officially_confirmed`).
- **AI Engine**: Provider-abstracted assistant with mandatory veterinary safety disclaimers and linear-trend production forecasting with insufficient-data guardrails.
- **Digital Livestock Credit Passport**: Canonical JSON + SHA-256 + Ed25519 digital signatures, explicit farmer consent, revocation, and public QR verification.
- **Offline-First PWA**: IndexedDB (Dexie.js) mutation queue, Service Worker app-shell caching, and idempotent `/api/v1/sync/batch` synchronization.

## Quick Start (Local Development)
```bash
# 1. Start PostgreSQL
docker compose up -d

# 2. Configure environment
cp .env.example .env

# 3. Install dependencies & build packages
npm install
npm run build:packages

# 4. Run database migrations & seed Ethiopian data
npm run db:migrate
npm run db:seed

# 5. Start API (port 8787) and Web PWA (port 5173)
npm run dev:api
npm run dev:web
```

## Verification & Testing
```bash
npm test          # Run Vitest unit, property-based (fast-check), and integration tests
npm run i18n:check # Verify 100% translation completeness across 7 languages x 13 namespaces
npm run build     # Build all packages, API, and Web PWA
```
