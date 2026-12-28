# ETHIO LIVESTOCK AI — Phase 7 Security Validation Report

All security controls were tested against the live Hono + PostgreSQL 16 API in `tests/integration/api-security-and-workflows.test.ts` and `tests/integration/phase7-security-and-media.test.ts`:

- **Authentication & Session Revocation**: Invalid, expired, and logged-out (`sessions.revoked_at`) JWTs return `401`.
- **RBAC & Geographic Isolation**: Farmers and Veterinarians receive `403` on `/api/v1/admin/*`; Farmers receive `403` on `/api/v1/veterinary/diagnose` and `/api/v1/veterinary/profiles/:id/verify`.
- **Cross-Tenant Isolation**: Cross-tenant farm, animal, transaction, credit passport, and R2 media access all return `403`.
- **SQL Injection & XSS**: Kysely parameterized queries block SQL injection in login/search; R2 media upload rejects `text/html` (`400`) and sets `X-Content-Type-Options: nosniff`.
- **Cryptographic Safety**: Production mode (`NODE_ENV=production`) refuses to issue Credit Passports with ephemeral keys if `SIGNING_PRIVATE_KEY_JWK` is missing; public QR verification omits `farmerReference`.
- **IoT Security**: Unauthenticated (`401`), stale-replay (`400`), rotated-key (`401`), and revoked-device (`403`) telemetry submissions are rejected.
