# ETHIO LIVESTOCK AI — Phase 7 Backup & Restore Validation

## 1. Real Restoration Test Evidence (2026-12-28)
Executed against PostgreSQL 16 (`ethio-livestock-pg`) using a separate isolated database `ethio_restore_verify` (zero modification to `ethio_livestock_ai`):

```bash
pg_dump -U ethio -d ethio_livestock_ai -Fc -f /tmp/ethio_backup_test.dump
createdb -U ethio ethio_restore_verify
pg_restore -U ethio -d ethio_restore_verify /tmp/ethio_backup_test.dump
psql -U ethio -d ethio_restore_verify -c "SELECT count(*) AS roles FROM roles;" -c "SELECT count(*) AS regions FROM regions;" -c "SELECT count(*) AS breeds FROM breeds;"
dropdb -U ethio ethio_restore_verify
```

- **Exit Code**: `0`
- **Verified Counts in Restored DB**: `roles = 14`, `regions = 14`, `breeds = 27`.

## 2. Backup Frequency & Recovery Objectives
- **Backup Frequency**: Automated daily `pg_dump` (encrypted at rest) + managed PostgreSQL WAL/PITR.
- **Target RPO**: 24 hours (daily dump) / < 5 minutes (with managed PITR).
- **Target RTO**: < 1 hour.
- **Outstanding Risk**: Automated off-site backup cron and R2 bucket lifecycle rules must be enabled on the production PostgreSQL and Cloudflare R2 accounts by the owner.
