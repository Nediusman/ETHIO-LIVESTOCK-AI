# ETHIO LIVESTOCK AI — Security & Threat Model

## 1. Security Controls Implemented
- **Password Hashing**: PBKDF2-SHA256 (`100,000` iterations, 16-byte random per-user salt) via Web Crypto API (`crypto.subtle`), constant-time comparison.
- **Session & Token Security**: HMAC-SHA256 JWTs with `HttpOnly`, `SameSite=Lax` cookies and Bearer token support.
- **14-Role RBAC & Tenant Isolation**: Every farm, animal, batch, production, financial, and health endpoint verifies `owner_id === user.sub` unless explicitly authorized (e.g., `veterinarian` for clinical diagnosis, `extension_worker` for field visits, or tiered government administrators).
- **Credit Passport Cryptography**:
  - Canonical JSON + SHA-256 + Ed25519 digital signatures.
  - Private keys (`SIGNING_PRIVATE_KEY_JWK`) are never bundled in frontend code or stored in public tables.
  - Explicit farmer consent (`consentGranted: true`) is enforced at issuance and logged in `consent_records`.
  - Revocation immediately invalidates public QR verification.
- **Veterinary & Disease Safety**:
  - Farmers cannot self-approve clinical diagnoses (`POST /api/v1/veterinary/diagnose` requires `veterinarian` role).
  - Disease surveillance separates `farmer_reported`, `suspected`, `vet_assessed`, and `officially_confirmed`.
- **Rate Limiting & Headers**: Per-IP/path rate limiting on `/api/v1/auth/*`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`.

## 2. Threat Model Matrix
| Threat | Mitigation |
|---|---|
| Cross-tenant data access (IDOR) | `owner_id` ownership check on every farm/animal/transaction query |
| Credit Passport forgery | Ed25519 signature + canonical SHA-256 hash verification against public key registry |
| Offline duplicate financial transactions | Idempotency keys (`idempotency_key` unique constraint in PostgreSQL) |
| Silent overwrite of clinical/financial records | Conflict detection in `@ethio/offline-sync` |
| Unverified IoT sensor spoofing | Per-device `api_key_hash` (SHA-256) authentication via `x-device-api-key` |
