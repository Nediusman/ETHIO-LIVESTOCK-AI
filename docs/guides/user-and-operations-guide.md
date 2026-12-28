# ETHIO LIVESTOCK AI — User, Veterinary, Extension & Admin Guide

## 1. Farmers & Pastoralists
- **Languages**: Switch anytime between English, Afaan Oromoo, Amharic (`አማርኛ`), Somali, Afar, Tigrinya (`ትግርኛ`), and Arabic (`العربية` with automatic RTL).
- **Calendars**: Toggle between **Ethiopian Calendar (EC)** and **Gregorian Calendar (GC)** in the top bar.
- **Offline-First**: Register animals or log records when offline; the app queues them in IndexedDB and syncs idempotently when connectivity returns.
- **Credit Passport**: Grant explicit consent in **Finance & Credit Passport** to issue an Ed25519-signed passport verifiable via QR code.

## 2. Veterinarians
- Register with the `veterinarian` role.
- Review farmer-submitted health concerns and record clinical diagnoses, treatment plans, medications, and follow-up dates via `/api/v1/veterinary/diagnose`.

## 3. Extension Workers & Government Administrators
- Extension workers log farm visits with optional GPS metadata (with farmer consent) via `/api/v1/extension/visits`.
- Tiered administrators (`federal_admin` → `regional_admin` → `zone_admin` → `woreda_admin` → `kebele_officer`) access aggregated surveillance and registration statistics via `/api/v1/admin/overview`.
