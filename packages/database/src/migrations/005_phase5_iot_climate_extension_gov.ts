import { type Kysely, sql } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  // 1. IOT THRESHOLDS, ALERTS & ASSIGNMENTS
  await db.schema
    .createTable('sensor_threshold_rules')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('device_id', 'uuid', (col) => col.notNull().references('devices.id').onDelete('cascade'))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('owner_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('sensor_type', 'varchar(48)', (col) => col.notNull())
    .addColumn('min_value', 'double precision')
    .addColumn('max_value', 'double precision')
    .addColumn('severity', 'varchar(24)', (col) => col.notNull().defaultTo('warning'))
    .addColumn('active', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('device_alerts')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('device_id', 'uuid', (col) => col.notNull().references('devices.id').onDelete('cascade'))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('owner_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('rule_id', 'uuid', (col) => col.references('sensor_threshold_rules.id').onDelete('set null'))
    .addColumn('sensor_type', 'varchar(48)', (col) => col.notNull())
    .addColumn('observed_value', 'double precision', (col) => col.notNull())
    .addColumn('threshold_note', 'text', (col) => col.notNull())
    .addColumn('severity', 'varchar(24)', (col) => col.notNull())
    .addColumn('status', 'varchar(24)', (col) => col.notNull().defaultTo('open'))
    .addColumn('acknowledged_by', 'uuid', (col) => col.references('users.id'))
    .addColumn('resolved_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('device_assignments')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('device_id', 'uuid', (col) => col.notNull().references('devices.id').onDelete('cascade'))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('assigned_by', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('notes', 'text')
    .addColumn('assigned_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  // 2. CLIMATE ALERTS
  await db.schema
    .createTable('climate_alerts')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('owner_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('alert_type', 'varchar(48)', (col) => col.notNull())
    .addColumn('severity', 'varchar(24)', (col) => col.notNull())
    .addColumn('message', 'text', (col) => col.notNull())
    .addColumn('source', 'varchar(80)', (col) => col.notNull())
    .addColumn('status', 'varchar(24)', (col) => col.notNull().defaultTo('active'))
    .addColumn('observed_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  // 3. EXTENSION WORKERS, TRAININGS & DISTRICT REPORTS
  await db.schema
    .createTable('extension_workers')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('user_id', 'uuid', (col) => col.notNull().unique().references('users.id').onDelete('cascade'))
    .addColumn('organization', 'varchar(150)', (col) => col.notNull())
    .addColumn('region_id', 'uuid', (col) => col.references('regions.id'))
    .addColumn('zone_id', 'uuid', (col) => col.references('zones.id'))
    .addColumn('woreda_id', 'uuid', (col) => col.references('woredas.id'))
    .addColumn('verification_status', 'varchar(24)', (col) => col.notNull().defaultTo('pending'))
    .addColumn('verified_by', 'uuid', (col) => col.references('users.id'))
    .addColumn('verified_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('farmer_training_records')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('extension_worker_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('topic', 'varchar(150)', (col) => col.notNull())
    .addColumn('attendee_count', 'integer', (col) => col.notNull().defaultTo(1))
    .addColumn('notes', 'text')
    .addColumn('conducted_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('district_reports')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('submitted_by', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('woreda_name', 'varchar(120)', (col) => col.notNull())
    .addColumn('period_label', 'varchar(32)', (col) => col.notNull())
    .addColumn('summary', 'text', (col) => col.notNull())
    .addColumn('status', 'varchar(24)', (col) => col.notNull().defaultTo('submitted'))
    .addColumn('reviewed_by', 'uuid', (col) => col.references('users.id'))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  // 4. GOVERNMENT REPORT AUDIT LOGS
  await db.schema
    .createTable('report_generation_logs')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('user_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('report_type', 'varchar(64)', (col) => col.notNull())
    .addColumn('format', 'varchar(16)', (col) => col.notNull())
    .addColumn('scope_tier', 'varchar(32)', (col) => col.notNull())
    .addColumn('generated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema.createIndex('idx_device_alerts_device').ifNotExists().on('device_alerts').column('device_id').execute();
  await db.schema.createIndex('idx_threshold_rules_device').ifNotExists().on('sensor_threshold_rules').column('device_id').execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  const tables = [
    'report_generation_logs',
    'district_reports',
    'farmer_training_records',
    'extension_workers',
    'climate_alerts',
    'device_assignments',
    'device_alerts',
    'sensor_threshold_rules',
  ];
  for (const t of tables) {
    await db.schema.dropTable(t).ifExists().cascade().execute();
  }
}
