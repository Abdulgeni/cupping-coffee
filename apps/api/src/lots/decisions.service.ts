import {
  type Decision,
  type LotDetail,
  type LotVerdict,
  type Member,
  type NewDecision,
  newerThan,
  weigh,
} from '@addis/contracts';
import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { desc, eq, inArray } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { lotDecision, user } from '../db/schema.js';
import { DB } from '../tokens.js';

const HISTORY = 20;

type Evidence = Pick<LotDetail, 'gradings' | 'ecx' | 'cuppings'>;

/**
 * What the lab knew at that time. A phone without internet can decide now and grade the beans
 * again before either of them gets here, and then the decision is still an honest one. What
 * the person saw always counts, because the times of two answers can differ by some seconds.
 */
function knownAt({ gradings, ecx, cuppings }: Evidence, time: Date, basis: NewDecision['basis']) {
  const wasThere = (at: string) => Date.parse(at) <= time.getTime();
  return {
    gradings: gradings.filter((one) => one.id === basis.green || wasThere(one.gradedAt)),
    ecx: ecx.filter((one) => one.id === basis.ecx || wasThere(one.gradedAt)),
    cuppings: cuppings.filter((one) => one.coffeeId === basis.score || wasThere(one.revealedAt)),
  };
}

/** What the lab decided about its lots. */
@Injectable()
export class DecisionsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** `evidence` is what the server knows. Somebody who saw less has to look again. */
  async add(
    lotId: string,
    { id, ago, verdict, reason, basis }: NewDecision,
    evidence: Evidence,
    by: Member,
  ): Promise<{ id: string }> {
    // This comes first, because something new can arrive between two tries of one decision.
    const [known] = await this.db.select().from(lotDecision).where(eq(lotDecision.id, id));
    if (known) {
      // The same person sent it again because the first answer got lost.
      if (known.decidedBy === by.id && known.lotId === lotId) return { id };
      throw new ConflictException('This decision already exists');
    }
    const decidedAt = new Date(Date.now() - ago);
    const seen = weigh(knownAt(evidence, decidedAt, basis));
    if (newerThan(basis, seen.basis).length > 0) {
      throw new ConflictException('There is something new about this lot');
    }
    await this.db
      .insert(lotDecision)
      .values({ id, lotId, verdict, reason, basis, facts: seen.facts, decidedAt, decidedBy: by.id })
      .onConflictDoNothing();
    return { id };
  }

  /** Newest first. */
  async of(lotId: string): Promise<Decision[]> {
    const rows = await this.db
      .select({
        id: lotDecision.id,
        decidedAt: lotDecision.decidedAt,
        decidedBy: user.name,
        verdict: lotDecision.verdict,
        reason: lotDecision.reason,
        basis: lotDecision.basis,
        facts: lotDecision.facts,
      })
      .from(lotDecision)
      .leftJoin(user, eq(user.id, lotDecision.decidedBy))
      .where(eq(lotDecision.lotId, lotId))
      .orderBy(desc(lotDecision.decidedAt), desc(lotDecision.id))
      .limit(HISTORY);
    return rows.map((row) => ({ ...row, decidedAt: row.decidedAt.toISOString() }));
  }

  /** The newest decision about each lot, in one query. */
  async newest(lotIds: string[]): Promise<Map<string, LotVerdict>> {
    const rows = await this.db
      .selectDistinctOn([lotDecision.lotId], {
        lotId: lotDecision.lotId,
        verdict: lotDecision.verdict,
      })
      .from(lotDecision)
      .where(inArray(lotDecision.lotId, lotIds))
      .orderBy(lotDecision.lotId, desc(lotDecision.decidedAt), desc(lotDecision.id));
    return new Map(rows.map(({ lotId, verdict }) => [lotId, verdict]));
  }
}
