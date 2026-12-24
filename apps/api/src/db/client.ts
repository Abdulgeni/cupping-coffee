import { drizzle } from 'drizzle-orm/node-postgres';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import pg from 'pg';
import * as schema from './schema.js';

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/** Neon links say "require", which pg is about to weaken. This always checks the certificate. */
export const databaseUrl = (url: string) =>
  url.replace(/([?&]sslmode=)(require|prefer)\b/, '$1verify-full');

export function connect(url: string) {
  const pool = new pg.Pool({
    connectionString: databaseUrl(url),
    max: 10,
    connectionTimeoutMillis: 15_000,
    idleTimeoutMillis: 30_000,
  });
  // Neon closes sleeping connections. The pool opens a new one when it is needed.
  pool.on('error', (error) => console.warn(`Database connection closed: ${error.message}`));
  return { db: drizzle(pool, { schema }) as Db, close: () => pool.end() };
}
