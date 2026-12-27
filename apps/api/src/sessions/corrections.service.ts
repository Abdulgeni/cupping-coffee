import { randomUUID } from 'node:crypto';
import type { Member } from '@addis/contracts';
import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { correction, scoreSheet, sessionCoffee } from '../db/schema.js';
import { DB } from '../tokens.js';
import { closed, SessionsService } from './sessions.service.js';

/**
 * Fixing a mistake in a locked sheet. Only its cupper can ask, and only the host can open
 * it. After the reveal it is too late, because then everybody knows the names.
 */
@Injectable()
export class CorrectionsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(SessionsService) private readonly sessions: SessionsService,
  ) {}

  /** Asking again changes the reason. */
  async ask(id: string, coffeeId: string, member: Member, reason: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const { session, current } = await this.sessions.openSheet(tx, id, coffeeId, member, true);
      if (session.status !== 'scoring') throw closed('The scoring is closed');
      if (current?.total == null) throw new ConflictException('This sheet is not locked');
      const { id: sheetId, total, sheet, notes, description } = current;
      await tx
        .insert(correction)
        .values({ id: randomUUID(), sheetId, reason, total, sheet, notes, description })
        .onConflictDoUpdate({
          target: correction.sheetId,
          targetWhere: isNull(correction.openedAt),
          set: { reason },
        });
    });
  }

  async takeBack(id: string, coffeeId: string, member: Member): Promise<void> {
    await this.db.transaction(async (tx) => {
      const { current } = await this.sessions.openSheet(tx, id, coffeeId, member, true);
      if (!current) return;
      await tx
        .delete(correction)
        .where(and(eq(correction.sheetId, current.id), isNull(correction.openedAt)));
    });
  }

  /** Opening it twice does it once. */
  async open(id: string, correctionId: string, host: Member): Promise<void> {
    await this.db.transaction(async (tx) => {
      const session = await this.sessions.hosted(tx, id, host);
      const [asked] = await tx
        .select({ sheetId: correction.sheetId, openedAt: correction.openedAt })
        .from(correction)
        .innerJoin(scoreSheet, eq(scoreSheet.id, correction.sheetId))
        .innerJoin(sessionCoffee, eq(sessionCoffee.id, scoreSheet.coffeeId))
        .where(and(eq(correction.id, correctionId), eq(sessionCoffee.sessionId, id)));
      if (!asked) throw new NotFoundException('This request was taken back');
      if (asked.openedAt) return;
      if (session.status !== 'scoring') throw closed('The scoring is closed');
      await tx
        .update(correction)
        .set({ openedAt: new Date(), openedBy: host.id })
        .where(eq(correction.id, correctionId));
      await tx
        .update(scoreSheet)
        // The new revision tells every device that its locked copy is out of date.
        .set({ total: null, lockedAt: null, revision: sql`${scoreSheet.revision} + 1` })
        .where(eq(scoreSheet.id, asked.sheetId));
    });
  }
}
