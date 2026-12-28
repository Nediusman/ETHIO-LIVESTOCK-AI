# ETHIO LIVESTOCK AI — Database Backup & Disaster Recovery

## 1. Backup Strategy
- **PostgreSQL**: Automated daily logical backups (`pg_dump --format=custom --no-owner`) encrypted at rest, plus managed provider point-in-time recovery (PITR) where supported.
- **Media (Cloudflare R2)**: Enable R2 object versioning / lifecycle retention rules for `media/*`.

## 2. Proposed Recovery Objectives (Target — Unverified in Production)
- **RPO (Recovery Point Objective)**: 24 hours (daily `pg_dump`) or < 5 minutes with managed PostgreSQL WAL/PITR.
- **RTO (Recovery Time Objective)**: < 1 hour for database restore + Cloudflare Worker redeploy.

## 3. Restore Procedure (Staging / Isolated Test DB Only)
```bash
# 1. Create an isolated restore database (NEVER overwrite production directly)
createdb ethio_restore_verify

# 2. Restore backup
pg_restore --dbname=ethio_restore_verify ethio_backup_YYYYMMDD.dump

# 3. Verify row counts and run migration status check
psql -d ethio_restore_verify -c "SELECT count(*) FROM users; SELECT count(*) FROM credit_passports;"
```
