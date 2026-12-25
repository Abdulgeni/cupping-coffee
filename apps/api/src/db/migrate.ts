import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { databaseUrl } from './client.js';

/** Brings the tables up to date. It changes nothing when they already are. */
export async function migrateDatabase(url: string): Promise<void> {
  const pool = new pg.Pool({
    connectionString: databaseUrl(url),
    max: 1,
    connectionTimeoutMillis: 15_000,
  });
  try {
    await migrate(drizzle(pool), {
      migrationsFolder: fileURLToPath(new URL('../../drizzle', import.meta.url)),
    });
    console.log('DATABASE READY');
  } finally {
    await pool.end();
  }
}
