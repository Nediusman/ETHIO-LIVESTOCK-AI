import { type Kysely, sql } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  // 1. VETERINARY WORKFLOWS
  await db.schema
    .createTable('appointments')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('farmer_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('veterinarian_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('animal_id', 'uuid', (col) => col.references('animals.id').onDelete('set null'))
    .addColumn('scheduled_at', 'timestamptz', (col) => col.notNull())
    .addColumn('duration_minutes', 'integer', (col) => col.notNull().defaultTo(30))
    .addColumn('reason', 'varchar(250)', (col) => col.notNull())
    .addColumn('status', 'varchar(24)', (col) => col.notNull().defaultTo('requested'))
    .addColumn('notes', 'text')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('treatments')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('disease_report_id', 'uuid', (col) => col.notNull().references('disease_reports.id').onDelete('cascade'))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('veterinarian_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('treatment_plan', 'text', (col) => col.notNull())
    .addColumn('status', 'varchar(24)', (col) => col.notNull().defaultTo('active'))
    .addColumn('started_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('ended_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('prescriptions')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('treatment_id', 'uuid', (col) => col.notNull().references('treatments.id').onDelete('cascade'))
    .addColumn('medication_name', 'varchar(150)', (col) => col.notNull())
    .addColumn('dosage', 'varchar(120)', (col) => col.notNull())
    .addColumn('duration_days', 'integer', (col) => col.notNull())
    .addColumn('instructions', 'text')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('vaccination_campaigns')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('created_by', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('title', 'varchar(150)', (col) => col.notNull())
    .addColumn('species_code', 'varchar(32)', (col) => col.notNull())
    .addColumn('vaccine_name', 'varchar(150)', (col) => col.notNull())
    .addColumn('region_name', 'varchar(120)')
    .addColumn('target_count', 'integer', (col) => col.notNull().defaultTo(0))
    .addColumn('administered_count', 'integer', (col) => col.notNull().defaultTo(0))
    .addColumn('start_date', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('end_date', 'timestamptz')
    .addColumn('status', 'varchar(24)', (col) => col.notNull().defaultTo('planned'))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  // 2. AI & PREDICTIONS
  await db.schema
    .createTable('ai_interactions')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('user_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('language', 'varchar(8)', (col) => col.notNull())
    .addColumn('species_code', 'varchar(32)')
    .addColumn('question', 'text', (col) => col.notNull())
    .addColumn('answer', 'text', (col) => col.notNull())
    .addColumn('provider', 'varchar(80)', (col) => col.notNull())
    .addColumn('model_version', 'varchar(64)', (col) => col.notNull())
    .addColumn('disclaimer', 'text', (col) => col.notNull())
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('ai_recommendations')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('owner_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('category', 'varchar(48)', (col) => col.notNull())
    .addColumn('recommendation', 'text', (col) => col.notNull())
    .addColumn('rationale', 'text', (col) => col.notNull())
    .addColumn('supporting_records', 'jsonb', (col) => col.notNull().defaultTo(sql`'[]'::jsonb`))
    .addColumn('limitations', 'text', (col) => col.notNull())
    .addColumn('requires_vet_review', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('prediction_records')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('owner_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('product_type', 'varchar(48)', (col) => col.notNull())
    .addColumn('forecast_period_days', 'integer', (col) => col.notNull())
    .addColumn('sufficient_data', 'boolean', (col) => col.notNull())
    .addColumn('predicted_value', 'double precision')
    .addColumn('lower_bound', 'double precision')
    .addColumn('upper_bound', 'double precision')
    .addColumn('confidence', 'double precision', (col) => col.notNull())
    .addColumn('model_version', 'varchar(48)', (col) => col.notNull())
    .addColumn('assumptions', 'jsonb', (col) => col.notNull().defaultTo(sql`'[]'::jsonb`))
    .addColumn('limitations', 'jsonb', (col) => col.notNull().defaultTo(sql`'[]'::jsonb`))
    .addColumn('generated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  // 3. OFFLINE CONFLICTS & SYNC HISTORY
  await db.schema
    .createTable('sync_conflicts')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('operation_id', 'uuid', (col) => col.notNull())
    .addColumn('user_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('device_id', 'varchar(100)', (col) => col.notNull())
    .addColumn('entity_type', 'varchar(48)', (col) => col.notNull())
    .addColumn('entity_id', 'uuid', (col) => col.notNull())
    .addColumn('local_payload', 'jsonb', (col) => col.notNull())
    .addColumn('server_payload', 'jsonb', (col) => col.notNull())
    .addColumn('reason', 'text', (col) => col.notNull())
    .addColumn('status', 'varchar(24)', (col) => col.notNull().defaultTo('open'))
    .addColumn('resolved_by', 'uuid', (col) => col.references('users.id'))
    .addColumn('resolved_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('synchronization_logs')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('user_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('device_id', 'varchar(100)', (col) => col.notNull())
    .addColumn('applied_count', 'integer', (col) => col.notNull().defaultTo(0))
    .addColumn('duplicate_count', 'integer', (col) => col.notNull().defaultTo(0))
    .addColumn('conflict_count', 'integer', (col) => col.notNull().defaultTo(0))
    .addColumn('failed_count', 'integer', (col) => col.notNull().defaultTo(0))
    .addColumn('synced_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema.createIndex('idx_appointments_vet').ifNotExists().on('appointments').column('veterinarian_id').execute();
  await db.schema.createIndex('idx_appointments_farmer').ifNotExists().on('appointments').column('farmer_id').execute();
  await db.schema.createIndex('idx_sync_conflicts_user').ifNotExists().on('sync_conflicts').column('user_id').execute();
  await db.schema.createIndex('idx_ai_interactions_user').ifNotExists().on('ai_interactions').column('user_id').execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  const tables = [
    'synchronization_logs',
    'sync_conflicts',
    'prediction_records',
    'ai_recommendations',
    'ai_interactions',
    'vaccination_campaigns',
    'prescriptions',
    'treatments',
    'appointments',
  ];
  for (const t of tables) {
    await db.schema.dropTable(t).ifExists().cascade().execute();
  }
}
