import type { Member } from '@addis/contracts';
import { and, eq, isNotNull, ne, or, sql } from 'drizzle-orm';
import { cuppingSession, scoreSheet, sessionCupper } from '../db/schema.js';

export const isRevealed = eq(cuppingSession.status, 'revealed');

/**
 * The scores that count for a lot, for the panel agreement and on the first screen. At an open
 * table everybody knew the names, and at a blind one only the host did. At a double-blind
 * table nobody could connect a name to a code.
 */
export const isBlindScore = and(
  isNotNull(scoreSheet.lockedAt),
  ne(cuppingSession.kind, 'open'),
  or(eq(cuppingSession.kind, 'double'), ne(scoreSheet.memberId, cuppingSession.hostId)),
  // The host can leave one cupper out, and then none of those scores count anywhere.
  sql`not exists (select 1 from "session_cupper" as "left_out" where "left_out"."session_id" = ${cuppingSession.id} and "left_out"."member_id" = ${scoreSheet.memberId} and "left_out"."left_out_at" is not null)`,
);

/** Who may open a table. The query has to join the seat of this person, if there is one. */
export const isPartOf = (member: Member) =>
  member.role === 'admin'
    ? undefined
    : or(
        eq(cuppingSession.hostId, member.id),
        eq(cuppingSession.helperId, member.id),
        isNotNull(sessionCupper.memberId),
      );
