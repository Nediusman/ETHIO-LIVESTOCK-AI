import { type Kysely, sql } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  // 1. FINANCIAL EXTENSIONS
  await db.schema
    .createTable('budgets')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('owner_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('category', 'varchar(80)', (col) => col.notNull())
    .addColumn('period_type', 'varchar(16)', (col) => col.notNull().defaultTo('monthly'))
    .addColumn('period_label', 'varchar(32)', (col) => col.notNull())
    .addColumn('planned_minor', 'bigint', (col) => col.notNull())
    .addColumn('currency', 'varchar(3)', (col) => col.notNull().defaultTo('ETB'))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('payments')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('invoice_id', 'uuid', (col) => col.notNull().references('invoices.id').onDelete('cascade'))
    .addColumn('farm_id', 'uuid', (col) => col.notNull().references('farms.id').onDelete('cascade'))
    .addColumn('owner_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('amount_minor', 'bigint', (col) => col.notNull())
    .addColumn('currency', 'varchar(3)', (col) => col.notNull().defaultTo('ETB'))
    .addColumn('payment_method', 'varchar(48)', (col) => col.notNull().defaultTo('cash'))
    .addColumn('reference_number', 'varchar(100)')
    .addColumn('paid_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('exchange_rates')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('base_currency', 'varchar(3)', (col) => col.notNull().defaultTo('ETB'))
    .addColumn('target_currency', 'varchar(3)', (col) => col.notNull())
    .addColumn('rate', 'double precision', (col) => col.notNull())
    .addColumn('source', 'varchar(80)', (col) => col.notNull().defaultTo('admin_configured'))
    .addColumn('effective_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  // 2. CREDIT PASSPORT SHARING & ACCESS LOGS
  await db.schema
    .createTable('passport_sharing_permissions')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('passport_id', 'uuid', (col) => col.notNull().references('credit_passports.id').onDelete('cascade'))
    .addColumn('farmer_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('recipient_name', 'varchar(150)', (col) => col.notNull())
    .addColumn('recipient_type', 'varchar(32)', (col) => col.notNull())
    .addColumn('purpose', 'varchar(250)', (col) => col.notNull())
    .addColumn('allowed_fields', 'jsonb', (col) => col.notNull().defaultTo(sql`'[]'::jsonb`))
    .addColumn('expires_at', 'timestamptz', (col) => col.notNull())
    .addColumn('withdrawn_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('passport_access_logs')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('passport_id', 'uuid', (col) => col.notNull().references('credit_passports.id').onDelete('cascade'))
    .addColumn('accessor_type', 'varchar(32)', (col) => col.notNull())
    .addColumn('accessor_id', 'varchar(120)')
    .addColumn('purpose', 'varchar(250)')
    .addColumn('accessed_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  // 3. MARKETPLACE EXTENSIONS
  await db.schema
    .createTable('marketplace_messages')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('listing_id', 'uuid', (col) => col.notNull().references('listings.id').onDelete('cascade'))
    .addColumn('order_id', 'uuid', (col) => col.references('orders.id').onDelete('set null'))
    .addColumn('sender_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('receiver_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('body', 'text', (col) => col.notNull())
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('reviews')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('order_id', 'uuid', (col) => col.notNull().references('orders.id').onDelete('cascade'))
    .addColumn('listing_id', 'uuid', (col) => col.notNull().references('listings.id').onDelete('cascade'))
    .addColumn('reviewer_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('seller_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('rating', 'integer', (col) => col.notNull())
    .addColumn('comment', 'text')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('disputes')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('order_id', 'uuid', (col) => col.notNull().references('orders.id').onDelete('cascade'))
    .addColumn('raised_by', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('reason', 'text', (col) => col.notNull())
    .addColumn('status', 'varchar(24)', (col) => col.notNull().defaultTo('open'))
    .addColumn('resolution_notes', 'text')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('listing_reports')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('listing_id', 'uuid', (col) => col.notNull().references('listings.id').onDelete('cascade'))
    .addColumn('reported_by', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('reason', 'text', (col) => col.notNull())
    .addColumn('status', 'varchar(24)', (col) => col.notNull().defaultTo('open'))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('saved_listings')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('user_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('listing_id', 'uuid', (col) => col.notNull().references('listings.id').onDelete('cascade'))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  // 4. NOTIFICATIONS
  await db.schema
    .createTable('notifications')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('user_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('category', 'varchar(48)', (col) => col.notNull())
    .addColumn('title', 'varchar(150)', (col) => col.notNull())
    .addColumn('body', 'text', (col) => col.notNull())
    .addColumn('channel', 'varchar(24)', (col) => col.notNull().defaultTo('in_app'))
    .addColumn('status', 'varchar(24)', (col) => col.notNull().defaultTo('sent'))
    .addColumn('idempotency_key', 'uuid', (col) => col.unique())
    .addColumn('read_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('notification_preferences')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('user_id', 'uuid', (col) => col.notNull().unique().references('users.id').onDelete('cascade'))
    .addColumn('in_app_enabled', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('push_enabled', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('sms_enabled', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('email_enabled', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('language', 'varchar(8)', (col) => col.notNull().defaultTo('en'))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('notification_deliveries')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('notification_id', 'uuid', (col) => col.notNull().references('notifications.id').onDelete('cascade'))
    .addColumn('channel', 'varchar(24)', (col) => col.notNull())
    .addColumn('provider', 'varchar(48)', (col) => col.notNull())
    .addColumn('status', 'varchar(24)', (col) => col.notNull())
    .addColumn('attempt_count', 'integer', (col) => col.notNull().defaultTo(1))
    .addColumn('error_message', 'text')
    .addColumn('delivered_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema.createIndex('idx_budgets_farm').ifNotExists().on('budgets').column('farm_id').execute();
  await db.schema.createIndex('idx_payments_invoice').ifNotExists().on('payments').column('invoice_id').execute();
  await db.schema.createIndex('idx_notifications_user').ifNotExists().on('notifications').column('user_id').execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  const tables = [
    'notification_deliveries',
    'notification_preferences',
    'notifications',
    'saved_listings',
    'listing_reports',
    'disputes',
    'reviews',
    'marketplace_messages',
    'passport_access_logs',
    'passport_sharing_permissions',
    'exchange_rates',
    'payments',
    'budgets',
  ];
  for (const t of tables) {
    await db.schema.dropTable(t).ifExists().cascade().execute();
  }
}
