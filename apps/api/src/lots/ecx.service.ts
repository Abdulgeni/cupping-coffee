import { type EcxGrading, judgeEcx, type Member, type NewEcx } from '@addis/contracts';
import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { desc, eq, inArray } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { ecxSheet, lot, user } from '../db/schema.js';
import { DB } from '../tokens.js';

const HISTORY = 20;

/** The ECX sheets of a lot. The grade is worked out from the sheet and never stored. */
@Injectable()
export class EcxService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async add(lotId: string, { id, ago, sheet }: NewEcx, by: Member): Promise<{ id: string }> {
    const [found] = await this.db.select({ id: lot.id }).from(lot).where(eq(lot.id, lotId));
    if (!found) throw new NotFoundException('This lot does not exist');
    const [made] = await this.db
      .insert(ecxSheet)
      .values({ id, lotId, sheet, gradedAt: new Date(Date.now() - ago), gradedBy: by.id })
      .onConflictDoNothing()
      .returning({ id: ecxSheet.id });
    if (made) return made;
    const [known] = await this.db.select().from(ecxSheet).where(eq(ecxSheet.id, id));
    // The same person sent it again because the first answer got lost.
    if (known?.gradedBy === by.id && known.lotId === lotId) return { id };
    throw new ConflictException('This sheet already exists');
  }

  /** Newest first. */
  async of(lotId: string): Promise<EcxGrading[]> {
    const rows = await this.db
      .select({
        id: ecxSheet.id,
        gradedAt: ecxSheet.gradedAt,
        gradedBy: user.name,
        sheet: ecxSheet.sheet,
      })
      .from(ecxSheet)
      .leftJoin(user, eq(user.id, ecxSheet.gradedBy))
      .where(eq(ecxSheet.lotId, lotId))
      .orderBy(desc(ecxSheet.gradedAt), desc(ecxSheet.id))
      .limit(HISTORY);
    return rows.map((row) => ({ ...row, gradedAt: row.gradedAt.toISOString() }));
  }

  /** The grade on the newest sheet of each lot, in one query. A lot without one is left out. */
  async newest(lotIds: string[]) {
    const rows = await this.db
      .selectDistinctOn([ecxSheet.lotId], { lotId: ecxSheet.lotId, sheet: ecxSheet.sheet })
      .from(ecxSheet)
      .where(inArray(ecxSheet.lotId, lotIds))
      .orderBy(ecxSheet.lotId, desc(ecxSheet.gradedAt), desc(ecxSheet.id));
    return new Map(
      rows.flatMap(({ lotId, sheet }) => {
        const { grade, total } = judgeEcx(sheet);
        return grade === null ? [] : [[lotId, { grade, total }] as const];
      }),
    );
  }
}
