import type {
  Comparison,
  Lot,
  LotDetail,
  LotFields,
  LotPage,
  LotQuery,
  LotSummary,
  Member,
  NewDecision,
  NewLot,
  Step,
} from '@addis/contracts';
import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  and,
  asc,
  avg,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  isNull,
  or,
  sql,
} from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { cursorOf, olderThan, withWords } from '../db/page.js';
import {
  cuppingSession,
  ecxSheet,
  greenGrading,
  lot,
  lotDecision,
  sampleRoast,
  scoreSheet,
  sessionCoffee,
  sessionCupper,
} from '../db/schema.js';
import { FormsService } from '../forms/forms.service.js';
import { isBlindScore, isRevealed } from '../sessions/blind.js';
import { profileOf, summarize } from '../sessions/results.js';
import { DB } from '../tokens.js';
import { DecisionsService } from './decisions.service.js';
import { EcxService } from './ecx.service.js';
import { GradingsService } from './gradings.service.js';
import { RoastsService } from './roasts.service.js';

const HISTORY = 50;

/** What a lot waits for: `stepOf` from the contracts, as the database says it. */
const stepColumn = sql<Step>`case
  when (
    select ${lotDecision.verdict} from ${lotDecision} where ${lotDecision.lotId} = ${lot.id}
    order by ${lotDecision.decidedAt} desc, ${lotDecision.id} desc limit 1
  ) in ('approved', 'rejected') then 'done'
  when exists (
    select 1 from ${scoreSheet}
    join ${sessionCoffee} on ${sessionCoffee.id} = ${scoreSheet.coffeeId}
    join ${cuppingSession} on ${cuppingSession.id} = ${sessionCoffee.sessionId}
    where ${sessionCoffee.lotId} = ${lot.id} and ${isRevealed} and ${isBlindScore}
  ) then 'decide'
  when not exists (select 1 from ${greenGrading} where ${greenGrading.lotId} = ${lot.id})
    then 'grade'
  when not exists (select 1 from ${sampleRoast} where ${sampleRoast.lotId} = ${lot.id})
    then 'roast'
  else 'cup' end`;

/**
 * Whether there is something new since the last decision. A lot on hold with nothing new
 * already has its answer.
 */
const hasNews = sql`coalesce((
    select max(${lotDecision.decidedAt}) from ${lotDecision} where ${lotDecision.lotId} = ${lot.id}
  ), '-infinity') < greatest((
    select max(${cuppingSession.revealedAt}) from ${sessionCoffee}
    join ${cuppingSession} on ${cuppingSession.id} = ${sessionCoffee.sessionId}
    where ${sessionCoffee.lotId} = ${lot.id} and ${isRevealed} and ${cuppingSession.kind} <> 'open'
  ), (
    select max(${greenGrading.gradedAt}) from ${greenGrading}
    where ${greenGrading.lotId} = ${lot.id}
  ), (
    select max(${ecxSheet.gradedAt}) from ${ecxSheet} where ${ecxSheet.lotId} = ${lot.id}
  ))`;

function toLot({ awayAt, createdBy, createdAt, updatedAt, ...fields }: typeof lot.$inferSelect) {
  return { ...fields, createdAt: createdAt.toISOString(), isAway: awayAt !== null } satisfies Lot;
}

@Injectable()
export class LotsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(GradingsService) private readonly gradings: GradingsService,
    @Inject(EcxService) private readonly ecx: EcxService,
    @Inject(RoastsService) private readonly roasts: RoastsService,
    @Inject(DecisionsService) private readonly decisions: DecisionsService,
    @Inject(FormsService) private readonly forms: FormsService,
  ) {}

  /** Always seven queries, however many lots there are. */
  async list(query: LotQuery, onlyWithNews = false): Promise<LotPage> {
    const { limit, cursor, find, away, step } = query;
    const words = withWords(find);
    const rows = await this.db
      .select()
      .from(lot)
      .where(
        and(
          away === 'yes' ? isNotNull(lot.awayAt) : isNull(lot.awayAt),
          find
            ? or(
                ...[lot.name, lot.region, lot.place, lot.station, lot.reference].map((column) =>
                  ilike(column, words),
                ),
              )
            : undefined,
          step ? sql`${stepColumn} = ${step}` : undefined,
          onlyWithNews ? hasNews : undefined,
          cursor ? olderThan(lot, cursor) : undefined,
        ),
      )
      .orderBy(desc(lot.createdAt), desc(lot.id))
      .limit(limit + 1);
    const items = rows.slice(0, limit);
    const last = items.at(-1);
    return {
      items: await this.summaries(items),
      nextCursor: last && rows.length > limit ? cursorOf(last) : null,
    };
  }

  /** How many lots in the store wait for each step. */
  async countSteps(): Promise<Record<Step, number>> {
    const rows = await this.db
      // In brackets, or drizzle leaves out the names of the tables.
      .select({ step: sql<Step>`(${stepColumn})`, total: count() })
      .from(lot)
      .where(isNull(lot.awayAt))
      .groupBy(sql`1`);
    const of = (step: Step) => rows.find((row) => row.step === step)?.total ?? 0;
    return {
      grade: of('grade'),
      roast: of('roast'),
      cup: of('cup'),
      decide: of('decide'),
      done: of('done'),
    };
  }

  /** Every lot in the store, for a spreadsheet. */
  async all(): Promise<LotSummary[]> {
    const found: LotSummary[] = [];
    let cursor: string | undefined;
    do {
      const page = await this.list({ limit: 100, find: '', away: 'no', cursor });
      found.push(...page.items);
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
    return found;
  }

  async compare(ids: string[]): Promise<Comparison> {
    const rows = await this.db.select().from(lot).where(inArray(lot.id, ids));
    if (rows.length < ids.length) throw notFound();
    const chosen = await this.summaries(
      rows.toSorted((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)),
    );
    const tables = await this.db
      .select({
        coffeeId: scoreSheet.coffeeId,
        sheet: scoreSheet.sheet,
        protocolId: cuppingSession.protocolId,
        protocolVersion: cuppingSession.protocolVersion,
      })
      .from(scoreSheet)
      .innerJoin(sessionCoffee, eq(sessionCoffee.id, scoreSheet.coffeeId))
      .innerJoin(cuppingSession, eq(cuppingSession.id, sessionCoffee.sessionId))
      .where(
        and(
          inArray(
            scoreSheet.coffeeId,
            chosen.flatMap(({ latest }) => latest?.coffeeId ?? []),
          ),
          isRevealed,
          isBlindScore,
        ),
      );
    const forms = await this.forms.book();
    return {
      lots: chosen.map((one) => {
        const own = tables.filter((row) => row.coffeeId === one.latest?.coffeeId);
        const [first] = own;
        if (!first) return { ...one, cup: null };
        const form = forms.find(first.protocolId, first.protocolVersion);
        return {
          ...one,
          cup: {
            form: { id: first.protocolId, name: form?.name ?? first.protocolId },
            cuppers: own.length,
            profile: profileOf(own.map(({ sheet }) => sheet)),
          },
        };
      }),
    };
  }

  /** Everything the lab found out about these lots, in six queries. */
  private async summaries(items: (typeof lot.$inferSelect)[]): Promise<LotSummary[]> {
    const cupped = this.db
      .select({
        lotId: sessionCoffee.lotId,
        coffeeId: sql<string>`${sessionCoffee.id}`.as('coffee_id'),
        revealedAt: cuppingSession.revealedAt,
        average: avg(scoreSheet.total).mapWith(Number).as('average'),
        place:
          sql<number>`row_number() over (partition by ${sessionCoffee.lotId} order by ${cuppingSession.revealedAt} desc, ${sessionCoffee.id})`.as(
            'place',
          ),
        total: sql<number>`count(*) over (partition by ${sessionCoffee.lotId})`.as('total'),
      })
      .from(sessionCoffee)
      .innerJoin(cuppingSession, eq(cuppingSession.id, sessionCoffee.sessionId))
      .innerJoin(scoreSheet, eq(scoreSheet.coffeeId, sessionCoffee.id))
      .where(
        and(
          inArray(
            sessionCoffee.lotId,
            items.map((item) => item.id),
          ),
          isRevealed,
          isBlindScore,
        ),
      )
      .groupBy(sessionCoffee.id, cuppingSession.id)
      .as('cupped');
    const latest = await this.db.select().from(cupped).where(eq(cupped.place, 1));
    const sheets = await this.blindSheets(latest.map((row) => row.coffeeId));
    const ids = items.map((item) => item.id);
    const graded = await this.gradings.newest(ids);
    const ecxGraded = await this.ecx.newest(ids);
    const decided = await this.decisions.newest(ids);
    const roasted = await this.roasts.newest(ids);

    return items.map((item) => {
      const found = latest.find((row) => row.lotId === item.id);
      return {
        ...toLot(item),
        green: graded.get(item.id) ?? null,
        verdict: decided.get(item.id) ?? null,
        ecx: ecxGraded.get(item.id) ?? null,
        roast: roasted.get(item.id) ?? null,
        cuppings: Number(found?.total ?? 0),
        latest: found?.revealedAt
          ? {
              coffeeId: found.coffeeId,
              average: found.average,
              revealedAt: found.revealedAt.toISOString(),
              notes: summarize(sheets.filter((s) => s.coffeeId === found.coffeeId)).notes,
            }
          : null,
      };
    });
  }

  async create({ id, lot: fields }: NewLot, by: Member): Promise<{ id: string }> {
    const [made] = await this.db
      .insert(lot)
      // The time is set here because the page cursor needs whole milliseconds.
      .values({ ...fields, id, createdBy: by.id, createdAt: new Date() })
      .onConflictDoNothing()
      .returning({ id: lot.id });
    if (made) return made;
    const [known] = await this.db.select({ by: lot.createdBy }).from(lot).where(eq(lot.id, id));
    // The same person sent it again because the first answer got lost.
    if (known?.by !== by.id) throw new ConflictException('This lot already exists');
    return { id };
  }

  async update(id: string, change: LotFields | { awayAt: Date | null }): Promise<void> {
    const changed = await this.db
      .update(lot)
      .set(change)
      .where(eq(lot.id, id))
      .returning({ id: lot.id });
    if (changed.length === 0) throw notFound();
  }

  /** A lot page must never tell that the lot is on a table that is still blind. */
  async detail(id: string, member: Member): Promise<LotDetail> {
    const found = await this.find(id);
    const coffees = await this.db
      .select({
        id: sessionCoffee.id,
        session: cuppingSession,
        cupperId: sessionCupper.memberId,
      })
      .from(sessionCoffee)
      .innerJoin(cuppingSession, eq(cuppingSession.id, sessionCoffee.sessionId))
      .leftJoin(
        sessionCupper,
        and(eq(sessionCupper.sessionId, cuppingSession.id), eq(sessionCupper.memberId, member.id)),
      )
      .where(and(eq(sessionCoffee.lotId, id), isRevealed))
      .orderBy(desc(cuppingSession.revealedAt), asc(sessionCoffee.id))
      .limit(HISTORY);
    const sheets = await this.blindSheets(coffees.map((coffee) => coffee.id));
    const forms = await this.forms.book();
    return {
      ...toLot(found),
      gradings: await this.gradings.of(id),
      decisions: await this.decisions.of(id),
      ecx: await this.ecx.of(id),
      roasts: await this.roasts.of(id),
      cuppings: coffees.flatMap(({ id: coffeeId, session, cupperId }) => {
        if (!session.revealedAt) return [];
        const counted = sheets.filter((sheet) => sheet.coffeeId === coffeeId);
        const mayOpen =
          member.role === 'admin' || session.hostId === member.id || cupperId !== null;
        const form = forms.find(session.protocolId, session.protocolVersion);
        return {
          coffeeId,
          sessionId: mayOpen ? session.id : null,
          sessionName: session.name,
          revealedAt: session.revealedAt.toISOString(),
          kind: session.kind,
          form: { id: session.protocolId, name: form?.name ?? session.protocolId },
          cuppers: counted.length,
          ...summarize(counted),
        };
      }),
    };
  }

  async decide(id: string, decision: NewDecision, by: Member): Promise<{ id: string }> {
    return this.decisions.add(id, decision, await this.detail(id, by), by);
  }

  async find(id: string) {
    const [found] = await this.db.select().from(lot).where(eq(lot.id, id));
    if (!found) throw notFound();
    return found;
  }

  /** The scores that count, of coffees that are already known to be revealed. */
  private async blindSheets(coffeeIds: string[]) {
    const rows = await this.db
      .select({
        coffeeId: scoreSheet.coffeeId,
        total: scoreSheet.total,
        notes: scoreSheet.notes,
      })
      .from(scoreSheet)
      .innerJoin(sessionCoffee, eq(sessionCoffee.id, scoreSheet.coffeeId))
      .innerJoin(cuppingSession, eq(cuppingSession.id, sessionCoffee.sessionId))
      .where(and(inArray(scoreSheet.coffeeId, coffeeIds), isRevealed, isBlindScore));
    return rows.map((row) => ({ ...row, total: row.total ?? 0 }));
  }
}

const notFound = () => new NotFoundException('This lot does not exist');
