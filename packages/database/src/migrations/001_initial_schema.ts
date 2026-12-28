import { type Kysely, sql } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`CREATE EXTENSION IF NOT EXISTS "pgcrypto"`.execute(db);

  // 1. IDENTITY
  await db.schema
    .createTable('users')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('email', 'varchar(255)', (col) => col.unique())
    .addColumn('phone', 'varchar(32)', (col) => col.unique())
    .addColumn('password_hash', 'text', (col) => col.notNull())
    .addColumn('full_name', 'varchar(150)', (col) => col.notNull())
    .addColumn('preferred_language', 'varchar(8)', (col) => col.notNull().defaultTo('en'))
    .addColumn('calendar_preference', 'varchar(16)', (col) => col.notNull().defaultTo('ethiopian'))
    .addColumn('status', 'varchar(24)', (col) => col.notNull().defaultTo('active'))
    .addColumn('verified_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('deleted_at', 'timestamptz')
    .execute();

  await db.schema
    .createTable('roles')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('code', 'varchar(48)', (col) => col.notNull().unique())
    .addColumn('name', 'varchar(100)', (col) => col.notNull())
    .addColumn('description', 'text')
    .addColumn('tier', 'varchar(24)')
    .execute();

  // 2. GEOGRAPHY
  await db.schema
    .createTable('regions')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('code', 'varchar(20)', (col) => col.notNull().unique())
    .addColumn('name', 'varchar(120)', (col) => col.notNull())
    .addColumn('name_am', 'varchar(120)')
    .addColumn('name_om', 'varchar(120)')
    .addColumn('capital', 'varchar(120)')
    .execute();

  await db.schema
    .createTable('zones')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('region_id', 'uuid', (col) => col.notNull().references('regions.id').onDelete('cascade'))
    .addColumn('code', 'varchar(32)', (col) => col.notNull().unique())
    .addColumn('name', 'varchar(120)', (col) => col.notNull())
    .execute();

  await db.schema
    .createTable('woredas')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('zone_id', 'uuid', (col) => col.notNull().references('zones.id').onDelete('cascade'))
    .addColumn('code', 'varchar(32)', (col) => col.notNull().unique())
    .addColumn('name', 'varchar(120)', (col) => col.notNull())
    .execute();

  await db.schema
    .createTable('kebeles')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('woreda_id', 'uuid', (col) => col.notNull().references('woredas.id').onDelete('cascade'))
    .addColumn('name', 'varchar(120)', (col) => col.notNull())
    .execute();

  await db.schema
    .createTable('user_roles')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('user_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('role_id', 'uuid', (col) => col.notNull().references('roles.id').onDelete('cascade'))
    .addColumn('region_id', 'uuid', (col) => col.references('regions.id'))
    .addColumn('zone_id', 'uuid', (col) => col.references('zones.id'))
    .addColumn('woreda_id', 'uuid', (col) => col.references('woredas.id'))
    .addColumn('kebele_id', 'uuid', (col) => col.references('kebeles.id'))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('sessions')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('user_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('token_hash', 'text', (col) => col.notNull().unique())
    .addColumn('expires_at', 'timestamptz', (col) => col.notNull())
    .addColumn('ip_address', 'varchar(64)')
    .addColumn('user_agent', 'text')
    .addColumn('revoked_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('consent_records')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('user_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('consent_type', 'varchar(64)', (col) => col.notNull())
    .addColumn('granted', 'boolean', (col) => col.notNull())
    .addColumn('granted_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('withdrawn_at', 'timestamptz')
    .addColumn('metadata', 'jsonb', (col) => col.notNull().defaultTo(sql`'{}'::jsonb`))
    .execute();

  // 3. FARM
  await db.schema
    .createTable('farms')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('owner_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('name', 'varchar(150)', (col) => col.notNull())
    .addColumn('farm_type', 'varchar(32)', (col) => col.notNull())
    .addColumn('region_id', 'uuid', (col) => col.references('regions.id'))
    .addColumn('zone_id', 'uuid', (col) => col.references('zones.id'))
    .addColumn('woreda_id', 'uuid', (col) => col.references('woredas.id'))
    .addColumn('kebele_id', 'uuid', (col) => col.references('kebeles.id'))
    .addColumn('locality_name', 'varchar(120)')
    .addColumn('latitude', 'double precision')
    .addColumn('longitude', 'double precision')
    .addColumn('size_hectares', 'double precision')
    .addColumn('description', 'text')
    .addColumn('version', 'integer', (col) => col.notNull().defaultTo(1))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('deleted_at', 'timestamptz')
    .execute();

  // 4. LIVESTOCK
  await db.schema
    .createTable('species')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('code', 'varchar(32)', (col) => col.notNull().unique())
    .addColumn('name', 'varchar(80)', (col) => col.notNull())
    .execute();

  await db.schema
    .createTable('breeds')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('species_id', 'uuid', (col) => col.notNull().references('species.id').onDelete('cascade'))
    .addColumn('code', 'varchar(40)', (col) => col.notNull().unique())
    .addColumn('name', 'varchar(120)', (col) => col.notNull())
    .addColumn('origin', 'varchar(120)')
    .addColumn('purpose', 'varchar(120)')
    .addColumn('is_indigenous', 'boolean', (col) => col.notNull().defaultTo(true))
    .execute();

  await db.schema
    .createTable('animals')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('owner_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('species_code', 'varchar(32)', (col) => col.notNull())
    .addColumn('breed_code', 'varchar(40)')
    .addColumn('tag_number', 'varchar(64)', (col) => col.notNull())
    .addColumn('qr_code', 'varchar(120)', (col) => col.notNull().unique())
    .addColumn('name', 'varchar(100)')
    .addColumn('sex', 'varchar(16)', (col) => col.notNull())
    .addColumn('date_of_birth', 'timestamptz')
    .addColumn('estimated_age_months', 'integer')
    .addColumn('weight_kg', 'double precision')
    .addColumn('color', 'varchar(60)')
    .addColumn('status', 'varchar(24)', (col) => col.notNull().defaultTo('active'))
    .addColumn('acquisition_type', 'varchar(32)', (col) => col.notNull().defaultTo('born_on_farm'))
    .addColumn('metadata', 'jsonb', (col) => col.notNull().defaultTo(sql`'{}'::jsonb`))
    .addColumn('version', 'integer', (col) => col.notNull().defaultTo(1))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('deleted_at', 'timestamptz')
    .execute();

  await db.schema
    .createTable('animal_batches')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('owner_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('species_code', 'varchar(32)', (col) => col.notNull())
    .addColumn('breed_code', 'varchar(40)')
    .addColumn('batch_code', 'varchar(64)', (col) => col.notNull())
    .addColumn('name', 'varchar(120)', (col) => col.notNull())
    .addColumn('initial_count', 'integer', (col) => col.notNull())
    .addColumn('current_count', 'integer', (col) => col.notNull())
    .addColumn('purpose', 'varchar(100)')
    .addColumn('metadata', 'jsonb', (col) => col.notNull().defaultTo(sql`'{}'::jsonb`))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('production_records')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('owner_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('animal_id', 'uuid', (col) => col.references('animals.id').onDelete('set null'))
    .addColumn('batch_id', 'uuid', (col) => col.references('animal_batches.id').onDelete('set null'))
    .addColumn('species_code', 'varchar(32)', (col) => col.notNull())
    .addColumn('product_type', 'varchar(32)', (col) => col.notNull())
    .addColumn('quantity', 'double precision', (col) => col.notNull())
    .addColumn('unit', 'varchar(20)', (col) => col.notNull())
    .addColumn('recorded_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('notes', 'text')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  // 5. VETERINARY
  await db.schema
    .createTable('veterinary_profiles')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('user_id', 'uuid', (col) => col.notNull().unique().references('users.id').onDelete('cascade'))
    .addColumn('license_number', 'varchar(80)', (col) => col.notNull())
    .addColumn('specialization', 'varchar(120)')
    .addColumn('verification_status', 'varchar(24)', (col) => col.notNull().defaultTo('pending'))
    .addColumn('verified_by', 'uuid', (col) => col.references('users.id'))
    .addColumn('verified_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('disease_reports')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('owner_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('animal_id', 'uuid', (col) => col.references('animals.id').onDelete('set null'))
    .addColumn('batch_id', 'uuid', (col) => col.references('animal_batches.id').onDelete('set null'))
    .addColumn('reported_by', 'uuid', (col) => col.notNull().references('users.id'))
    .addColumn('symptoms', 'jsonb', (col) => col.notNull().defaultTo(sql`'[]'::jsonb`))
    .addColumn('severity', 'varchar(24)', (col) => col.notNull())
    .addColumn('status_level', 'varchar(32)', (col) => col.notNull().defaultTo('farmer_reported'))
    .addColumn('notes', 'text')
    .addColumn('diagnosis', 'text')
    .addColumn('treatment_plan', 'text')
    .addColumn('medications', 'jsonb', (col) => col.notNull().defaultTo(sql`'[]'::jsonb`))
    .addColumn('diagnosed_by', 'uuid', (col) => col.references('users.id'))
    .addColumn('diagnosed_at', 'timestamptz')
    .addColumn('follow_up_date', 'timestamptz')
    .addColumn('latitude', 'double precision')
    .addColumn('longitude', 'double precision')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('vaccinations')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('owner_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('animal_id', 'uuid', (col) => col.references('animals.id').onDelete('set null'))
    .addColumn('batch_id', 'uuid', (col) => col.references('animal_batches.id').onDelete('set null'))
    .addColumn('vaccine_name', 'varchar(120)', (col) => col.notNull())
    .addColumn('administered_by', 'uuid', (col) => col.references('users.id'))
    .addColumn('administered_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('next_due_at', 'timestamptz')
    .addColumn('batch_number', 'varchar(64)')
    .addColumn('notes', 'text')
    .execute();

  // 6. FINANCE (integer minor units / santim for decimal safety)
  await db.schema
    .createTable('transactions')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('owner_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('type', 'varchar(16)', (col) => col.notNull())
    .addColumn('category', 'varchar(80)', (col) => col.notNull())
    .addColumn('amount_minor', 'bigint', (col) => col.notNull())
    .addColumn('currency', 'varchar(3)', (col) => col.notNull().defaultTo('ETB'))
    .addColumn('tax_rate_percent', 'double precision', (col) => col.notNull().defaultTo(0))
    .addColumn('tax_minor', 'bigint', (col) => col.notNull().defaultTo(0))
    .addColumn('total_minor', 'bigint', (col) => col.notNull())
    .addColumn('description', 'text', (col) => col.notNull())
    .addColumn('counterparty', 'varchar(150)')
    .addColumn('idempotency_key', 'uuid', (col) => col.unique())
    .addColumn('occurred_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('invoices')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('owner_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('invoice_number', 'varchar(48)', (col) => col.notNull().unique())
    .addColumn('customer_name', 'varchar(150)', (col) => col.notNull())
    .addColumn('subtotal_minor', 'bigint', (col) => col.notNull())
    .addColumn('tax_minor', 'bigint', (col) => col.notNull().defaultTo(0))
    .addColumn('total_minor', 'bigint', (col) => col.notNull())
    .addColumn('currency', 'varchar(3)', (col) => col.notNull().defaultTo('ETB'))
    .addColumn('status', 'varchar(24)', (col) => col.notNull().defaultTo('issued'))
    .addColumn('issued_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('due_at', 'timestamptz')
    .execute();

  // 7. CREDIT PASSPORT
  await db.schema
    .createTable('signing_key_metadata')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('key_id', 'varchar(64)', (col) => col.notNull().unique())
    .addColumn('algorithm', 'varchar(24)', (col) => col.notNull().defaultTo('Ed25519'))
    .addColumn('public_key_jwk', 'jsonb', (col) => col.notNull())
    .addColumn('status', 'varchar(24)', (col) => col.notNull().defaultTo('active'))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('rotated_at', 'timestamptz')
    .execute();

  await db.schema
    .createTable('credit_passports')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('passport_code', 'varchar(48)', (col) => col.notNull().unique())
    .addColumn('farmer_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('payload', 'jsonb', (col) => col.notNull())
    .addColumn('canonical_hash', 'varchar(64)', (col) => col.notNull())
    .addColumn('signature', 'text', (col) => col.notNull())
    .addColumn('key_id', 'varchar(64)', (col) => col.notNull())
    .addColumn('signature_version', 'varchar(16)', (col) => col.notNull().defaultTo('v1'))
    .addColumn('status', 'varchar(24)', (col) => col.notNull().defaultTo('active'))
    .addColumn('include_vet_history', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('issued_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('expires_at', 'timestamptz', (col) => col.notNull())
    .addColumn('revoked_at', 'timestamptz')
    .execute();

  await db.schema
    .createTable('verification_events')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('passport_id', 'uuid', (col) => col.notNull().references('credit_passports.id').onDelete('cascade'))
    .addColumn('verifier_ip', 'varchar(64)')
    .addColumn('valid', 'boolean', (col) => col.notNull())
    .addColumn('reason', 'text')
    .addColumn('verified_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  // 8. MARKETPLACE
  await db.schema
    .createTable('listings')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('seller_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('category', 'varchar(48)', (col) => col.notNull())
    .addColumn('species_code', 'varchar(32)')
    .addColumn('animal_id', 'uuid', (col) => col.references('animals.id').onDelete('set null'))
    .addColumn('title', 'varchar(150)', (col) => col.notNull())
    .addColumn('description', 'text', (col) => col.notNull())
    .addColumn('asking_price_minor', 'bigint', (col) => col.notNull())
    .addColumn('quantity', 'integer', (col) => col.notNull().defaultTo(1))
    .addColumn('location_name', 'varchar(150)', (col) => col.notNull())
    .addColumn('status', 'varchar(24)', (col) => col.notNull().defaultTo('active'))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('orders')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('listing_id', 'uuid', (col) => col.notNull().references('listings.id').onDelete('cascade'))
    .addColumn('buyer_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('seller_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('quantity', 'integer', (col) => col.notNull().defaultTo(1))
    .addColumn('offered_price_minor', 'bigint', (col) => col.notNull())
    .addColumn('status', 'varchar(24)', (col) => col.notNull().defaultTo('requested'))
    .addColumn('notes', 'text')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  // 9. IOT & EXTENSION
  await db.schema
    .createTable('devices')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('owner_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('device_code', 'varchar(64)', (col) => col.notNull().unique())
    .addColumn('name', 'varchar(120)', (col) => col.notNull())
    .addColumn('api_key_hash', 'text', (col) => col.notNull())
    .addColumn('status', 'varchar(24)', (col) => col.notNull().defaultTo('active'))
    .addColumn('last_seen_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('sensor_readings')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('device_id', 'uuid', (col) => col.notNull().references('devices.id').onDelete('cascade'))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('sensor_type', 'varchar(48)', (col) => col.notNull())
    .addColumn('value', 'double precision', (col) => col.notNull())
    .addColumn('unit', 'varchar(20)', (col) => col.notNull())
    .addColumn('recorded_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('field_visits')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('extension_worker_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('purpose', 'varchar(150)', (col) => col.notNull())
    .addColumn('observations', 'text', (col) => col.notNull())
    .addColumn('recommendations', 'text')
    .addColumn('latitude', 'double precision')
    .addColumn('longitude', 'double precision')
    .addColumn('gps_accuracy_meters', 'double precision')
    .addColumn('visited_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  // 10. OFFLINE SYNC & AUDIT
  await db.schema
    .createTable('sync_operations')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey())
    .addColumn('idempotency_key', 'uuid', (col) => col.notNull().unique())
    .addColumn('device_id', 'varchar(100)', (col) => col.notNull())
    .addColumn('user_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('entity_type', 'varchar(48)', (col) => col.notNull())
    .addColumn('entity_id', 'uuid', (col) => col.notNull())
    .addColumn('operation_type', 'varchar(16)', (col) => col.notNull())
    .addColumn('payload', 'jsonb', (col) => col.notNull())
    .addColumn('status', 'varchar(24)', (col) => col.notNull())
    .addColumn('created_at', 'timestamptz', (col) => col.notNull())
    .addColumn('synced_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('audit_logs')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('user_id', 'uuid', (col) => col.references('users.id').onDelete('set null'))
    .addColumn('action', 'varchar(80)', (col) => col.notNull())
    .addColumn('resource_type', 'varchar(48)', (col) => col.notNull())
    .addColumn('resource_id', 'uuid')
    .addColumn('details', 'jsonb', (col) => col.notNull().defaultTo(sql`'{}'::jsonb`))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  // Indexes for tenant isolation and query performance
  await db.schema.createIndex('idx_farms_owner').ifNotExists().on('farms').column('owner_id').execute();
  await db.schema.createIndex('idx_animals_farm').ifNotExists().on('animals').column('farm_id').execute();
  await db.schema.createIndex('idx_animals_owner').ifNotExists().on('animals').column('owner_id').execute();
  await db.schema.createIndex('idx_transactions_farm').ifNotExists().on('transactions').column('farm_id').execute();
  await db.schema.createIndex('idx_disease_reports_farm').ifNotExists().on('disease_reports').column('farm_id').execute();
  await db.schema.createIndex('idx_sensor_readings_device').ifNotExists().on('sensor_readings').column('device_id').execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  const tables = [
    'audit_logs',
    'sync_operations',
    'field_visits',
    'sensor_readings',
    'devices',
    'orders',
    'listings',
    'verification_events',
    'credit_passports',
    'signing_key_metadata',
    'invoices',
    'transactions',
    'vaccinations',
    'disease_reports',
    'veterinary_profiles',
    'production_records',
    'animal_batches',
    'animals',
    'breeds',
    'species',
    'farms',
    'consent_records',
    'sessions',
    'user_roles',
    'kebeles',
    'woredas',
    'zones',
    'regions',
    'roles',
    'users',
  ];
  for (const t of tables) {
    await db.schema.dropTable(t).ifExists().cascade().execute();
  }
}
