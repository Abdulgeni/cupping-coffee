import { type Agreement, type Member, MIN_SHARED_COFFEES } from '@addis/contracts';
import { protocols } from '@addis/protocols';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, eq, gt, isNotNull, ne, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { cuppingSession, scoreSheet, sessionCoffee, user } from '../db/schema.js';
import { DB } from '../tokens.js';

const DAYS = 180;

@Injectable()
export class AgreementService {
  constructor(@Inject(DB) private readonly db: Db) {}

  /**
   * Compares every cupper with the average of the others on the same coffee. Their own
   * score stays out of that average, or small panels would look better than they are.
   * A judge sees the whole panel. A cupper sees only their own numbers.
   */
  async of(member: Member): Promise<Agreement> {
    const since = new Date(Date.now() - DAYS * 24 * 60 * 60 * 1000);
    const shared = this.db
      .select({
        protocolId: cuppingSession.protocolId,
        memberId: scoreSheet.memberId,
        total: sql<number>`${scoreSheet.total}`.as('own_total'),
        sum: sql<number>`sum(${scoreSheet.total}) over (partition by ${scoreSheet.coffeeId})`.as(
          'coffee_sum',
        ),
        cuppers: sql<number>`count(*) over (partition by ${scoreSheet.coffeeId})`.as(
          'coffee_cuppers',
        ),
      })
      .from(scoreSheet)
      .innerJoin(sessionCoffee, eq(sessionCoffee.id, scoreSheet.coffeeId))
      .innerJoin(cuppingSession, eq(cuppingSession.id, sessionCoffee.sessionId))
      .where(
        and(
          eq(cuppingSession.status, 'revealed'),
          gt(cuppingSession.revealedAt, since),
          isNotNull(scoreSheet.lockedAt),
          // Whoever set the table knew the names.
          ne(scoreSheet.memberId, cuppingSession.hostId),
        ),
      )
      .as('shared');
    const away = sql`${shared.total} - (${shared.sum} - ${shared.total}) / (${shared.cuppers} - 1)`;
    const rows = await this.db
      .select({
        protocolId: shared.protocolId,
        id: user.id,
        name: user.name,
        coffees: count(),
        lean: sql`avg(${away})`.mapWith(Number),
        distance: sql`avg(abs(${away}))`.mapWith(Number),
      })
      .from(shared)
      .innerJoin(user, eq(user.id, shared.memberId))
      .where(
        and(
          gt(shared.cuppers, 1),
          member.role === 'cupper' ? eq(shared.memberId, member.id) : undefined,
        ),
      )
      .groupBy(shared.protocolId, user.id, user.name)
      .orderBy(asc(user.name), asc(user.id));

    return {
      forms: protocols.flatMap(({ id: protocolId, name }) => {
        const cuppers = rows
          .filter((row) => row.protocolId === protocolId)
          .map(({ id, name, coffees, lean, distance }) => {
            const isEnough = coffees >= MIN_SHARED_COFFEES;
            return {
              id,
              name,
              coffees,
              lean: isEnough ? lean : null,
              distance: isEnough ? distance : null,
            };
          });
        return cuppers.length > 0 ? [{ protocolId, name, cuppers }] : [];
      }),
    };
  }
}
