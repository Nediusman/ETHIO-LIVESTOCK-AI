import { type Kysely, sql } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  // 1. UNIVERSAL & SPECIES LIFECYCLE TABLES
  await db.schema
    .createTable('animal_events')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('owner_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('animal_id', 'uuid', (col) => col.references('animals.id').onDelete('cascade'))
    .addColumn('batch_id', 'uuid', (col) => col.references('animal_batches.id').onDelete('cascade'))
    .addColumn('species_code', 'varchar(32)', (col) => col.notNull())
    .addColumn('event_type', 'varchar(48)', (col) => col.notNull())
    .addColumn('event_date', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('details', 'jsonb', (col) => col.notNull().defaultTo(sql`'{}'::jsonb`))
    .addColumn('notes', 'text')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('breeding_records')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('owner_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('species_code', 'varchar(32)', (col) => col.notNull())
    .addColumn('mother_animal_id', 'uuid', (col) => col.references('animals.id').onDelete('set null'))
    .addColumn('father_animal_id', 'uuid', (col) => col.references('animals.id').onDelete('set null'))
    .addColumn('batch_id', 'uuid', (col) => col.references('animal_batches.id').onDelete('set null'))
    .addColumn('method', 'varchar(32)', (col) => col.notNull().defaultTo('natural'))
    .addColumn('breeding_date', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('expected_birth_date', 'timestamptz')
    .addColumn('status', 'varchar(24)', (col) => col.notNull().defaultTo('bred'))
    .addColumn('notes', 'text')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('offspring_records')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('breeding_record_id', 'uuid', (col) => col.notNull().references('breeding_records.id').onDelete('cascade'))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('owner_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('offspring_animal_id', 'uuid', (col) => col.references('animals.id').onDelete('set null'))
    .addColumn('birth_date', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('count', 'integer', (col) => col.notNull().defaultTo(1))
    .addColumn('survival_status', 'varchar(24)', (col) => col.notNull().defaultTo('alive'))
    .addColumn('birth_weight_kg', 'double precision')
    .addColumn('notes', 'text')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('mortality_records')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('owner_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('animal_id', 'uuid', (col) => col.references('animals.id').onDelete('set null'))
    .addColumn('batch_id', 'uuid', (col) => col.references('animal_batches.id').onDelete('set null'))
    .addColumn('species_code', 'varchar(32)', (col) => col.notNull())
    .addColumn('count', 'integer', (col) => col.notNull().defaultTo(1))
    .addColumn('cause', 'varchar(150)', (col) => col.notNull())
    .addColumn('occurred_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('notes', 'text')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('livestock_transfers')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('to_farm_id', 'uuid', (col) => col.references('farms.id').onDelete('set null'))
    .addColumn('owner_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('animal_id', 'uuid', (col) => col.references('animals.id').onDelete('set null'))
    .addColumn('batch_id', 'uuid', (col) => col.references('animal_batches.id').onDelete('set null'))
    .addColumn('species_code', 'varchar(32)', (col) => col.notNull())
    .addColumn('transfer_type', 'varchar(32)', (col) => col.notNull())
    .addColumn('count', 'integer', (col) => col.notNull().defaultTo(1))
    .addColumn('counterparty_name', 'varchar(150)')
    .addColumn('price_minor', 'bigint')
    .addColumn('occurred_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('notes', 'text')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('livestock_ownership_records')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('animal_id', 'uuid', (col) => col.notNull().references('animals.id').onDelete('cascade'))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('owner_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('previous_owner_id', 'uuid', (col) => col.references('users.id').onDelete('set null'))
    .addColumn('acquisition_type', 'varchar(32)', (col) => col.notNull())
    .addColumn('effective_from', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('effective_to', 'timestamptz')
    .addColumn('notes', 'text')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  // 2. FARM MANAGEMENT TABLES
  await db.schema
    .createTable('farm_workers')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('owner_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('full_name', 'varchar(150)', (col) => col.notNull())
    .addColumn('phone', 'varchar(32)')
    .addColumn('role_title', 'varchar(80)', (col) => col.notNull())
    .addColumn('responsibilities', 'text')
    .addColumn('status', 'varchar(24)', (col) => col.notNull().defaultTo('active'))
    .addColumn('hired_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('farm_assets')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('owner_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('asset_type', 'varchar(48)', (col) => col.notNull())
    .addColumn('name', 'varchar(150)', (col) => col.notNull())
    .addColumn('quantity', 'integer', (col) => col.notNull().defaultTo(1))
    .addColumn('condition', 'varchar(32)', (col) => col.notNull().defaultTo('good'))
    .addColumn('estimated_value_minor', 'bigint')
    .addColumn('notes', 'text')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('farm_documents')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('owner_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('document_type', 'varchar(48)', (col) => col.notNull())
    .addColumn('title', 'varchar(150)', (col) => col.notNull())
    .addColumn('reference_number', 'varchar(80)')
    .addColumn('storage_key', 'text')
    .addColumn('notes', 'text')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('farm_activities')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('owner_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('activity_type', 'varchar(64)', (col) => col.notNull())
    .addColumn('title', 'varchar(150)', (col) => col.notNull())
    .addColumn('performed_by', 'varchar(150)')
    .addColumn('activity_date', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('notes', 'text')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('feed_inventory')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('owner_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('feed_name', 'varchar(120)', (col) => col.notNull())
    .addColumn('feed_type', 'varchar(48)', (col) => col.notNull())
    .addColumn('quantity_kg', 'double precision', (col) => col.notNull())
    .addColumn('reorder_level_kg', 'double precision')
    .addColumn('unit_cost_minor', 'bigint')
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('water_resources')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('owner_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('name', 'varchar(120)', (col) => col.notNull())
    .addColumn('source_type', 'varchar(48)', (col) => col.notNull())
    .addColumn('capacity_liters', 'double precision')
    .addColumn('availability_status', 'varchar(32)', (col) => col.notNull().defaultTo('adequate'))
    .addColumn('notes', 'text')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('pasture_records')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('owner_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('paddock_name', 'varchar(120)', (col) => col.notNull())
    .addColumn('area_hectares', 'double precision')
    .addColumn('forage_type', 'varchar(100)')
    .addColumn('condition', 'varchar(32)', (col) => col.notNull().defaultTo('good'))
    .addColumn('grazing_status', 'varchar(32)', (col) => col.notNull().defaultTo('active'))
    .addColumn('assessed_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('notes', 'text')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  // Indexes for tenant isolation and lifecycle queries
  await db.schema.createIndex('idx_animal_events_farm').ifNotExists().on('animal_events').column('farm_id').execute();
  await db.schema.createIndex('idx_animal_events_animal').ifNotExists().on('animal_events').column('animal_id').execute();
  await db.schema.createIndex('idx_breeding_farm').ifNotExists().on('breeding_records').column('farm_id').execute();
  await db.schema.createIndex('idx_mortality_farm').ifNotExists().on('mortality_records').column('farm_id').execute();
  await db.schema.createIndex('idx_transfers_farm').ifNotExists().on('livestock_transfers').column('farm_id').execute();
  await db.schema.createIndex('idx_ownership_animal').ifNotExists().on('livestock_ownership_records').column('animal_id').execute();
  await db.schema.createIndex('idx_farm_workers_farm').ifNotExists().on('farm_workers').column('farm_id').execute();
  await db.schema.createIndex('idx_feed_inventory_farm').ifNotExists().on('feed_inventory').column('farm_id').execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  const tables = [
    'pasture_records',
    'water_resources',
    'feed_inventory',
    'farm_activities',
    'farm_documents',
    'farm_assets',
    'farm_workers',
    'livestock_ownership_records',
    'livestock_transfers',
    'mortality_records',
    'offspring_records',
    'breeding_records',
    'animal_events',
  ];
  for (const t of tables) {
    await db.schema.dropTable(t).ifExists().cascade().execute();
  }
}
