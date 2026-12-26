import type { Member } from '@addis/contracts';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { cuppingSession, sessionCoffee, sessionCupper } from '../db/schema.js';
import { DB } from '../tokens.js';
import { closed, type Tx } from './sessions.service.js';

/** The time at which the water went into the bowls of each coffee. */
@Injectable()
export class ClockService {
  constructor(@Inject(DB) private readonly db: Db) {}

  /**
   * Starts the clock of one coffee. The first tap counts, so two people who tap at the same
   * table, or a phone that sends it again, change nothing.
   */
  async pour(id: string, coffeeId: string, member: Member, ago: number): Promise<Date> {
    return this.db.transaction(async (tx) => {
      const { pouredAt } = await this.bowls(tx, id, coffeeId, member);
      if (pouredAt) return pouredAt;
      const now = new Date(Date.now() - ago);
      await tx.update(sessionCoffee).set({ pouredAt: now }).where(eq(sessionCoffee.id, coffeeId));
      return now;
    });
  }

  /** For a tap on the wrong coffee. */
  async undo(id: string, coffeeId: string, member: Member): Promise<void> {
    await this.db.transaction(async (tx) => {
      await this.bowls(tx, id, coffeeId, member);
      await tx.update(sessionCoffee).set({ pouredAt: null }).where(eq(sessionCoffee.id, coffeeId));
    });
  }

  /** Everyone who works at the table may pour: the host and the cuppers. */
  private async bowls(tx: Tx, id: string, coffeeId: string, member: Member) {
    const [session] = await tx
      .select({ hostId: cuppingSession.hostId, status: cuppingSession.status })
      .from(cuppingSession)
      .where(eq(cuppingSession.id, id))
      .for('share');
    const [cupper] = await tx
      .select({ id: sessionCupper.memberId })
      .from(sessionCupper)
      .where(and(eq(sessionCupper.sessionId, id), eq(sessionCupper.memberId, member.id)));
    const [coffee] = await tx
      .select({ pouredAt: sessionCoffee.pouredAt })
      .from(sessionCoffee)
      .where(and(eq(sessionCoffee.id, coffeeId), eq(sessionCoffee.sessionId, id)))
      .for('update');
    if (!session || !coffee || (!cupper && session.hostId !== member.id)) {
      throw new NotFoundException('This session does not exist');
    }
    if (session.status !== 'scoring') throw closed('The scoring is closed');
    return coffee;
  }
}
