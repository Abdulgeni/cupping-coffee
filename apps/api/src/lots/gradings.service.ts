import { type Grading, judgeGreen, type Member, type NewGrading } from '@addis/contracts';
import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { desc, eq, inArray } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { greenGrading, lot, user } from '../db/schema.js';
import { DB } from '../tokens.js';

const HISTORY = 20;

/** What the graders found in the green beans of a lot. */
@Injectable()
export class GradingsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async add(lotId: string, { id, ago, green }: NewGrading, by: Member): Promise<{ id: string }> {
    const gradedAt = new Date(Date.now() - ago);
    return this.db.transaction(async (tx) => {
      const [found] = await tx
        .select({ id: lot.id })
        .from(lot)
        .where(eq(lot.id, lotId))
        .for('update');
      if (!found) throw new NotFoundException('This lot does not exist');
      const [made] = await tx
        .insert(greenGrading)
        .values({ id, lotId, green, gradedAt, gradedBy: by.id })
        .onConflictDoNothing()
        .returning({ id: greenGrading.id });
      if (!made) {
        const [known] = await tx.select().from(greenGrading).where(eq(greenGrading.id, id));
        // The same person sent it again because the first answer got lost.
        if (known?.gradedBy === by.id && known.lotId === lotId) return { id };
        throw new ConflictException('This grading already exists');
      }
      const [newest] = await tx
        .select({ id: greenGrading.id })
        .from(greenGrading)
        .where(eq(greenGrading.lotId, lotId))
        .orderBy(desc(greenGrading.gradedAt), desc(greenGrading.id))
        .limit(1);
      // The lot shows the last water that somebody measured.
      if (green.moisture !== null && newest?.id === id) {
        await tx.update(lot).set({ moisture: green.moisture }).where(eq(lot.id, lotId));
      }
      return { id };
    });
  }

  /** Newest first. */
  async of(lotId: string): Promise<Grading[]> {
    const rows = await this.db
      .select({
        id: greenGrading.id,
        gradedAt: greenGrading.gradedAt,
        gradedBy: user.name,
        green: greenGrading.green,
      })
      .from(greenGrading)
      .leftJoin(user, eq(user.id, greenGrading.gradedBy))
      .where(eq(greenGrading.lotId, lotId))
      .orderBy(desc(greenGrading.gradedAt), desc(greenGrading.id))
      .limit(HISTORY);
    return rows.map((row) => ({ ...row, gradedAt: row.gradedAt.toISOString() }));
  }

  /** The newest grading of each lot, in one query. */
  async newest(lotIds: string[]) {
    const rows = await this.db
      .selectDistinctOn([greenGrading.lotId], {
        lotId: greenGrading.lotId,
        green: greenGrading.green,
      })
      .from(greenGrading)
      .where(inArray(greenGrading.lotId, lotIds))
      .orderBy(greenGrading.lotId, desc(greenGrading.gradedAt), desc(greenGrading.id));
    return new Map(
      rows.map(({ lotId, green }) => {
        const { category1, category2, reasons } = judgeGreen(green);
        return [lotId, { category1, category2, isWithin: reasons.length === 0 }];
      }),
    );
  }
}
