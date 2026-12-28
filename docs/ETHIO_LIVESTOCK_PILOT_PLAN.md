# ETHIO LIVESTOCK AI — Ethiopian Controlled Pilot Plan

## 1. Pilot Scope & Participants
- **Target Cohort (40–60 participants)**:
  - 25 Smallholder & Pastoralist Farmers (Oromia, Amhara, Sidama, Somali)
  - 5 Licensed Ethiopian Veterinarians
  - 5 Agricultural Extension Workers
  - 3 Cooperative Managers & 2 Woreda/Regional Administrators
- **Consent & Data Protection**: All pilot participants sign explicit digital consent (`consent_records`) before issuing Credit Passports or recording optional GPS coordinates.

## 2. Onboarding & Training
- 7-language quick-start orientation (`en`, `om`, `am`, `so`, `aa`, `ti`, `ar`).
- Offline-first field training: registering farms/animals without connectivity and syncing via **Sync Now** when returning to network coverage.

## 3. Support, Bug Reporting & Escalation
- **Tier 1 (Field)**: Extension Workers collect offline/UI feedback.
- **Tier 2 (Veterinary/Clinical)**: Licensed Veterinarians handle all clinical escalations (AI outputs remain strictly non-diagnostic).
- **Tier 3 (Engineering)**: Critical bugs or security incidents trigger immediate Cloudflare Worker rollback (`wrangler rollback`) and PostgreSQL PITR/dump restore verification.
