# ETHIO LIVESTOCK AI — Environment Variables Reference

See [.env.example](file:///home/kali/agri/.env.example) for the template. Never commit real secrets.

| Variable | Scope | Required in Prod | Purpose |
|---|---|---|---|
| `DATABASE_URL` | API / DB | Yes (or `HYPERDRIVE`) | PostgreSQL connection string |
| `JWT_SECRET` | API | Yes (32+ chars) | HMAC-SHA256 JWT signing secret |
| `SIGNING_KEY_ID` | API | Yes | Active Ed25519 key identifier |
| `SIGNING_PRIVATE_KEY_JWK` | API Secret | Yes | Ed25519 private key JWK for Credit Passports |
| `SIGNING_PUBLIC_KEY_JWK` | API | Yes | Ed25519 public key JWK |
| `VITE_API_BASE_URL` | Web / Mobile | Yes (for Pages/Mobile) | Public HTTPS URL of deployed Workers API |
| `CORS_ORIGIN` | API | Yes | Allowed frontend origin |
| `AI_PROVIDER` | API | No (`local-fallback`) | `local-fallback` or `openai` |
| `OPENAI_API_KEY` | API Secret | Only if `AI_PROVIDER=openai` | External LLM API key |
| `SMS_PROVIDER`, `TWILIO_*` | API Secret | No | Optional SMS gateway credentials |
| `EMAIL_PROVIDER`, `RESEND_API_KEY` | API Secret | No | Optional email service credentials |
