import { migrateDatabase } from '../db/migrate.js';
import { readEnv } from '../env.js';

try {
  await migrateDatabase(readEnv().DATABASE_URL);
} catch (error) {
  const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
  console.error('The database was not changed:', cause instanceof Error ? cause.message : cause);
  process.exitCode = 1;
}
