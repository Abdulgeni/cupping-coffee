import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { readEnv } from '../env.js';
import { databaseUrl } from './client.js';

const pool = new pg.Pool({
  connectionString: databaseUrl(readEnv().DATABASE_URL),
  max: 1,
  connectionTimeoutMillis: 15_000,
});
try {
  await migrate(drizzle(pool), {
    migrationsFolder: fileURLToPath(new URL('../../drizzle', import.meta.url)),
  });
  console.log('DATABASE READY');
} catch (error) {
  const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
  console.error('The database was not changed:', cause instanceof Error ? cause.message : cause);
  process.exitCode = 1;
} finally {
  await pool.end();
}
