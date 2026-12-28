import { Migrator, type Migration, type MigrationProvider } from 'kysely';
import { createDbFromConnectionString } from './index.js';
import * as m001 from './migrations/001_initial_schema.js';

class StaticMigrationProvider implements MigrationProvider {
  async getMigrations(): Promise<Record<string, Migration>> {
    return {
      '001_initial_schema': m001,
    };
  }
}

export async function runMigrations(connectionString: string): Promise<void> {
  const db = createDbFromConnectionString(connectionString);
  const migrator = new Migrator({
    db,
    provider: new StaticMigrationProvider(),
  });
  const { error, results } = await migrator.migrateToLatest();
  results?.forEach((it) => {
    if (it.status === 'Success') {
      console.log(`Migration "${it.migrationName}" executed successfully`);
    } else if (it.status === 'Error') {
      console.error(`Failed to execute migration "${it.migrationName}"`);
    }
  });
  await db.destroy();
  if (error) {
    throw error;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL environment variable is required');
    process.exit(1);
  }
  runMigrations(url).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
