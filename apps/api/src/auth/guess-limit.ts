import { createHash, randomUUID } from 'node:crypto';
import { APIError } from 'better-auth';
import { createAuthMiddleware } from 'better-auth/api';
import { sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { rateLimit } from '../db/schema.js';

const WINDOW_MS = 10 * 60_000;
const MAX_TRIES = 20;

export const guessKey = (email: string) =>
  `account:${createHash('sha256').update(email.toLowerCase()).digest('hex')}`;

/**
 * Counts password tries for each account. Better Auth also counts them for each address,
 * but a visitor can lie about the address and cannot lie about the account they attack.
 */
export const limitGuesses = (db: Db) =>
  createAuthMiddleware(async (context) => {
    if (context.path !== '/sign-in/email') return;
    const now = Date.now();
    const isOver = sql`${rateLimit.lastRequest} < ${now - WINDOW_MS}`;
    const [row] = await db
      .insert(rateLimit)
      .values({
        id: randomUUID(),
        key: guessKey(String(context.body?.email ?? '')),
        count: 1,
        lastRequest: now,
      })
      .onConflictDoUpdate({
        target: rateLimit.key,
        set: {
          count: sql`case when ${isOver} then 1 else ${rateLimit.count} + 1 end`,
          lastRequest: sql`case when ${isOver} then ${now} else ${rateLimit.lastRequest} end`,
        },
      })
      .returning({ count: rateLimit.count });
    if (!row || row.count > MAX_TRIES) {
      throw new APIError('TOO_MANY_REQUESTS', { message: 'Too many tries for this account' });
    }
  });
