import type { Home, Member } from '@addis/contracts';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, isNotNull, isNull, ne, or, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import {
  correction,
  cuppingSession,
  scoreSheet,
  sessionCoffee,
  sessionCupper,
} from '../db/schema.js';
import { LotsService } from '../lots/lots.service.js';
import { summarize } from '../sessions/results.js';
import { SessionsService } from '../sessions/sessions.service.js';
import { DB } from '../tokens.js';

const TABLES = 12;
const TO_DECIDE = 5;
const LATEST = 6;

/** The first screen of one person. */
@Injectable()
export class HomeService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(SessionsService) private readonly sessions: SessionsService,
    @Inject(LotsService) private readonly lots: LotsService,
  ) {}

  async of(member: Member): Promise<Home> {
    const [{ items: tables }, asks, lots, latest] = await Promise.all([
      this.sessions.list(member, { limit: TABLES, find: '', status: 'scoring' }),
      this.asksFor(member),
      member.role === 'cupper' ? null : this.store(),
      this.latestFor(member),
    ]);
    return { tables, asks, lots, latest };
  }

  private async asksFor(member: Member): Promise<Home['asks']> {
    return this.db
      .select({
        sessionId: cuppingSession.id,
        sessionName: cuppingSession.name,
        count: count(),
      })
      .from(correction)
      .innerJoin(scoreSheet, eq(scoreSheet.id, correction.sheetId))
      .innerJoin(sessionCoffee, eq(sessionCoffee.id, scoreSheet.coffeeId))
      .innerJoin(cuppingSession, eq(cuppingSession.id, sessionCoffee.sessionId))
      .where(
        and(
          isNull(correction.openedAt),
          eq(cuppingSession.hostId, member.id),
          eq(cuppingSession.status, 'scoring'),
        ),
      )
      .groupBy(cuppingSession.id)
      .orderBy(desc(cuppingSession.createdAt), asc(cuppingSession.id));
  }

  private async store(): Promise<Home['lots']> {
    const [steps, { items }] = await Promise.all([
      this.lots.countSteps(),
      this.lots.list({ limit: TO_DECIDE, find: '', away: 'no', step: 'decide' }, true),
    ]);
    return {
      steps,
      toDecide: items.flatMap(({ id, name, region, process, latest }) =>
        latest ? [{ id, name, region, process, average: latest.average }] : [],
      ),
    };
  }

  /** Only tables that are revealed, and that this person may open. */
  private async latestFor(member: Member): Promise<Home['latest']> {
    const average = sql<number>`avg(${scoreSheet.total})`.mapWith(Number);
    const rows = await this.db
      .select({
        coffee: sessionCoffee,
        sessionName: cuppingSession.name,
        revealedAt: cuppingSession.revealedAt,
        average,
        notes: sql<string[][]>`json_agg(${scoreSheet.notes})`,
      })
      .from(scoreSheet)
      .innerJoin(sessionCoffee, eq(sessionCoffee.id, scoreSheet.coffeeId))
      .innerJoin(cuppingSession, eq(cuppingSession.id, sessionCoffee.sessionId))
      .leftJoin(
        sessionCupper,
        and(eq(sessionCupper.sessionId, cuppingSession.id), eq(sessionCupper.memberId, member.id)),
      )
      .where(
        and(
          eq(cuppingSession.status, 'revealed'),
          isNotNull(scoreSheet.lockedAt),
          ne(scoreSheet.memberId, cuppingSession.hostId),
          member.role === 'admin'
            ? undefined
            : or(eq(cuppingSession.hostId, member.id), isNotNull(sessionCupper.memberId)),
        ),
      )
      .groupBy(sessionCoffee.id, cuppingSession.id)
      .orderBy(desc(cuppingSession.revealedAt), desc(average), asc(sessionCoffee.code))
      .limit(LATEST);
    return rows.flatMap(({ coffee, revealedAt, notes, ...row }) => {
      const { id, sessionId, name, origin, process, lotId } = coffee;
      if (!revealedAt) return [];
      return {
        ...row,
        coffeeId: id,
        sessionId,
        revealedAt: revealedAt.toISOString(),
        identity: { name, origin, process, lotId },
        notes: summarize(notes.map((own) => ({ total: 0, notes: own }))).notes,
      };
    });
  }
}
