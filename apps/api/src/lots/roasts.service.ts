import type { Member, SampleRoast, SaveRoast } from '@addis/contracts';
import {
  ConflictException,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, desc, eq, inArray } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { cuppingSession, lot, sampleRoast, sessionCoffee, user } from '../db/schema.js';
import { DB } from '../tokens.js';

const HISTORY = 20;

const columns = {
  id: sampleRoast.id,
  roastedAt: sampleRoast.roastedAt,
  roastedBy: user.name,
  roast: sampleRoast.roast,
};
type Row = Omit<SampleRoast, 'roastedAt'> & { roastedAt: Date };
const toRoast = ({ id, roastedAt, roastedBy, roast }: Row): SampleRoast => ({
  id,
  roastedAt: roastedAt.toISOString(),
  roastedBy,
  roast,
});

/** How the samples of a lot were roasted. */
@Injectable()
export class RoastsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  /**
   * Writes down a roast, or completes it. The sender chooses the id, so sending it again is
   * safe. After the reveal of a table it is part of the results, and stays as it is.
   */
  async save(lotId: string, id: string, { ago, roast }: SaveRoast, by: Member): Promise<void> {
    const roastedAt = new Date(Date.now() - ago);
    await this.db.transaction(async (tx) => {
      const [found] = await tx
        .select({ id: lot.id })
        .from(lot)
        .where(eq(lot.id, lotId))
        .for('share');
      if (!found) throw new NotFoundException('This lot does not exist');
      const [made] = await tx
        .insert(sampleRoast)
        .values({ id, lotId, roast, roastedAt, roastedBy: by.id })
        .onConflictDoNothing()
        .returning({ id: sampleRoast.id });
      if (made) return;
      const [known] = await tx
        .select()
        .from(sampleRoast)
        .where(eq(sampleRoast.id, id))
        .for('update');
      if (known?.lotId !== lotId) throw new ConflictException('This roast already exists');
      const [reported] = await tx
        .select({ id: sessionCoffee.id })
        .from(sessionCoffee)
        .innerJoin(cuppingSession, eq(cuppingSession.id, sessionCoffee.sessionId))
        .where(and(eq(sessionCoffee.roastId, id), eq(cuppingSession.status, 'revealed')))
        .limit(1);
      if (reported) throw new HttpException('This roast is part of results already', 423);
      await tx.update(sampleRoast).set({ roast, roastedAt }).where(eq(sampleRoast.id, id));
    });
  }

  /** Newest first. */
  async of(lotId: string): Promise<SampleRoast[]> {
    const rows = await this.db
      .select(columns)
      .from(sampleRoast)
      .leftJoin(user, eq(user.id, sampleRoast.roastedBy))
      .where(eq(sampleRoast.lotId, lotId))
      .orderBy(desc(sampleRoast.roastedAt), desc(sampleRoast.id))
      .limit(HISTORY);
    return rows.map(toRoast);
  }

  /** The newest roast of each lot, in one query. */
  async newest(lotIds: string[]): Promise<Map<string, SampleRoast>> {
    const rows = await this.db
      .selectDistinctOn([sampleRoast.lotId], { ...columns, lotId: sampleRoast.lotId })
      .from(sampleRoast)
      .leftJoin(user, eq(user.id, sampleRoast.roastedBy))
      .where(inArray(sampleRoast.lotId, lotIds))
      .orderBy(sampleRoast.lotId, desc(sampleRoast.roastedAt), desc(sampleRoast.id));
    return new Map(rows.map((row) => [row.lotId, toRoast(row)]));
  }

  /** The roasts on the table of a session, by coffee. */
  async onTable(sessionId: string): Promise<Map<string, SampleRoast>> {
    const rows = await this.db
      .select({ ...columns, coffeeId: sessionCoffee.id })
      .from(sessionCoffee)
      .innerJoin(sampleRoast, eq(sampleRoast.id, sessionCoffee.roastId))
      .leftJoin(user, eq(user.id, sampleRoast.roastedBy))
      .where(eq(sessionCoffee.sessionId, sessionId));
    return new Map(rows.map((row) => [row.coffeeId, toRoast(row)]));
  }
}
