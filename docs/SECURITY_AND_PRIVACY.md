# ETHIO LIVESTOCK AI — Security & Privacy Specification

## 1. Authentication & Session Security
- **Password Hashing**: PBKDF2-SHA256 (`100,000` iterations, 16-byte random per-user salt, constant-time byte comparison).
- **Session Persistence & Revocation**: Every login/registration stores a SHA-256 hash of the JWT in PostgreSQL `sessions`. `authMiddleware` checks `revoked_at IS NULL` and `expires_at > now()`, ensuring `/api/v1/auth/logout` immediately invalidates the session.
- **Cookies**: `HttpOnly; Path=/; SameSite=Lax` (add `Secure` behind HTTPS in Cloudflare production).

## 2. Authorization & Geographic Boundaries
- **14 Roles**: `super_admin`, `federal_admin`, `regional_admin`, `zone_admin`, `woreda_admin`, `kebele_officer`, `extension_worker`, `farmer`, `cooperative_manager`, `veterinarian`, `livestock_trader`, `financial_institution_officer`, `researcher`, `iot_admin`.
- **Tenant Isolation**: Every farm, livestock, production, financial, and passport endpoint verifies `owner_id === user.sub`.
- **Geographic Scoping & Small-Group Privacy**: `/api/v1/admin/overview` scopes queries by `user_roles.region_id` for non-federal admins; `/api/v1/admin/analytics` suppresses species counts `< 5` to prevent individual farmer re-identification.

## 3. Cryptography & Credit Passport Privacy
- **Ed25519 + SHA-256 + Canonical JSON**: In `NODE_ENV=production`, `SIGNING_PRIVATE_KEY_JWK` and `SIGNING_PUBLIC_KEY_JWK` are mandatory (never falls back to ephemeral keys).
- **Public QR Privacy**: `/api/v1/verification/passport/:code` strips `farmerReference` and private identifiers, returning only authorized summary fields and logging access to `passport_access_logs`.
- **Personal Data Export**: Authenticated users can export their own records via `GET /api/v1/auth/export-my-data`.

## 4. Rate Limiting & Media Security
- **Rate Limiting**: `createRateLimiter` uses Cloudflare KV (`RATE_LIMIT_KV`) in production with safe local fallback.
- **R2 Media**: `/api/v1/media/upload` enforces MIME allowlist (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`), 5 MB size cap, path-traversal checks, and owner-scoped object keys.
