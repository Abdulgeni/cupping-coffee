import { randomInt, randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import {
  type CodeStyle,
  type CoffeeIdentity,
  canDescribe,
  type LockedSheet,
  type Member,
  type NewCoffee,
  type NewSession,
  type SavedSheet,
  type SaveSheet,
  type SessionChange,
  type SessionDetail,
  type SessionPage,
  type SessionQuery,
  type SessionResults,
  tagsFor,
} from '@addis/contracts';
import { InvalidSheetError, type Protocol, type Sheet, scoreSheet } from '@addis/protocols';
import {
  BadRequestException,
  ConflictException,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  isNull,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Db } from '../db/client.js';
import { cursorOf, olderThan, withWords } from '../db/page.js';
import {
  correction,
  cuppingSession,
  lot,
  sampleRoast,
  sessionCoffee,
  sessionCupper,
  scoreSheet as sheets,
  user,
} from '../db/schema.js';
import { type FormBook, FormsService } from '../forms/forms.service.js';
import { RoastsService } from '../lots/roasts.service.js';
import { DB } from '../tokens.js';
import { isPartOf } from './blind.js';
import { rankCoffees } from './results.js';

export type Tx = Pick<Db, 'select' | 'insert' | 'update' | 'delete'>;
type SessionRow = typeof cuppingSession.$inferSelect;

export const closed = (message: string) => new HttpException(message, 423);

/** Who left a cupper out. A second look at the user table, under another name. */
const leaver = alias(user, 'leaver');
const leftOutFields = {
  role: user.role,
  leftOutAt: sessionCupper.leftOutAt,
  leftOutReason: sessionCupper.leftOutReason,
  leftOutBy: leaver.name,
};
const leftOutOf = (row: {
  leftOutAt: Date | null;
  leftOutReason: string | null;
  leftOutBy: string | null;
}) =>
  row.leftOutAt && row.leftOutReason !== null
    ? { reason: row.leftOutReason, by: row.leftOutBy ?? '', at: row.leftOutAt.toISOString() }
    : null;
const notFound = () => new NotFoundException('This session does not exist');

/** Without vowels, so no code is a word, and without letters that look like another one. */
const LETTERS = 'BCDFGHJKLMNPRSTVWXZ';
const randomCode = {
  digits: () => String(randomInt(100, 1000)),
  letters: () => Array.from({ length: 3 }, () => LETTERS[randomInt(LETTERS.length)]).join(''),
};

/**
 * Random codes. Any two differ in at least two signs, so 114 and 144 never stand on the
 * same table. One code rules out 54 others at most, which leaves room for far more
 * coffees than a session can have. A, B, C and 1, 2, 3 are safe too, because the coffees
 * stand behind them in a random order.
 */
function codesFor(style: CodeStyle, howMany: number): string[] {
  if (style === 'alphabet') return tagsFor('digits', howMany);
  if (style === 'count') return tagsFor('alphabet', howMany);
  const codes: string[] = [];
  while (codes.length < howMany) {
    const code = randomCode[style]();
    const isClear = codes.every((other) => [...code].filter((d, i) => d !== other[i]).length > 1);
    if (isClear) codes.push(code);
  }
  return codes;
}

function shuffled<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [result[i], result[j]] = [result[j] as T, result[i] as T];
  }
  return result;
}

function protocolOf(
  forms: FormBook,
  session: Pick<SessionRow, 'protocolId' | 'protocolVersion'>,
): Protocol {
  const protocol = forms.find(session.protocolId, session.protocolVersion);
  if (!protocol) throw new Error(`Form ${session.protocolId} is missing`);
  return protocol;
}

function check(protocol: Protocol, sheet: Sheet) {
  try {
    return scoreSheet(protocol, sheet);
  } catch (error) {
    if (error instanceof InvalidSheetError) throw new UnprocessableEntityException(error.message);
    throw error;
  }
}

@Injectable()
export class SessionsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(RoastsService) private readonly roasts: RoastsService,
    @Inject(FormsService) private readonly forms: FormsService,
  ) {}

  async create(input: NewSession, host: Member): Promise<{ id: string }> {
    const forms = await this.forms.book();
    const protocol = forms.find(input.protocolId);
    if (!protocol || forms.isRetired(input.protocolId)) {
      throw new BadRequestException('This form does not exist');
    }
    if (input.describes && !canDescribe(protocol)) {
      throw new BadRequestException('This form cannot be described');
    }
    const id = input.id ?? randomUUID();
    const { kind, category, heldAt, helperId } = input;
    if (helperId === host.id) {
      throw new BadRequestException('The helper has to be somebody else');
    }
    const team = [...new Set([...input.cupperIds, ...(helperId ? [helperId] : [])])];
    const codes = codesFor(input.codes, input.coffees.length);
    const tags = tagsFor(input.codes, input.coffees.length);
    await this.db.transaction(async (tx) => {
      const [known] = await tx
        .select({ total: count() })
        .from(user)
        .where(and(inArray(user.id, team), isNull(user.leftAt), ne(user.role, 'guest')));
      if (known?.total !== team.length) {
        throw new BadRequestException('One of the cuppers is not in the team');
      }
      const [made] = await tx
        .insert(cuppingSession)
        .values({
          id,
          name: input.name,
          protocolId: protocol.id,
          protocolVersion: protocol.version,
          recipe: input.recipe,
          describes: input.describes,
          kind,
          category,
          heldAt: heldAt ? new Date(heldAt) : null,
          helperId,
          hostId: host.id,
          // Set here because the page cursor needs whole milliseconds.
          createdAt: new Date(),
        })
        .onConflictDoNothing()
        .returning({ id: cuppingSession.id });
      if (!made) {
        const [known] = await tx
          .select({ hostId: cuppingSession.hostId })
          .from(cuppingSession)
          .where(eq(cuppingSession.id, id));
        // The same person sent it again because the first answer got lost.
        if (known?.hostId === host.id) return;
        throw new ConflictException('This session already exists');
      }
      await tx.insert(sessionCoffee).values(
        // The tags follow the order in which the host chose the coffees. The codes never do.
        shuffled(
          (await this.identify(tx, input.coffees)).map((coffee, index) => ({
            ...coffee,
            tag: kind === 'double' ? (tags[index] ?? null) : null,
          })),
        ).map((coffee, position) => ({
          ...coffee,
          id: randomUUID(),
          sessionId: id,
          position,
          code: codes[position] as string,
        })),
      );
      await tx
        .insert(sessionCupper)
        .values(input.cupperIds.map((memberId) => ({ sessionId: id, memberId })));
    });
    return { id };
  }

  /** Always four queries, however many sessions there are. */
  async list(member: Member, query: SessionQuery): Promise<SessionPage> {
    const { limit, cursor, find, status, category } = query;
    const rows = await this.db
      .select({ session: cuppingSession, cupperId: sessionCupper.memberId })
      .from(cuppingSession)
      .leftJoin(
        sessionCupper,
        and(eq(sessionCupper.sessionId, cuppingSession.id), eq(sessionCupper.memberId, member.id)),
      )
      .where(
        and(
          isPartOf(member),
          category ? eq(cuppingSession.category, category) : undefined,
          status ? eq(cuppingSession.status, status) : undefined,
          find ? ilike(cuppingSession.name, withWords(find)) : undefined,
          cursor ? olderThan(cuppingSession, cursor) : undefined,
        ),
      )
      .orderBy(desc(cuppingSession.createdAt), desc(cuppingSession.id))
      .limit(limit + 1);
    const items = rows.slice(0, limit);
    const last = items.at(-1)?.session;
    const ids = items.map(({ session }) => session.id);
    const [coffees, cuppers, locked] = await Promise.all([
      this.db
        .select({ id: sessionCoffee.sessionId, total: count() })
        .from(sessionCoffee)
        .where(inArray(sessionCoffee.sessionId, ids))
        .groupBy(sessionCoffee.sessionId),
      this.db
        .select({ id: sessionCupper.sessionId, total: count() })
        .from(sessionCupper)
        .where(inArray(sessionCupper.sessionId, ids))
        .groupBy(sessionCupper.sessionId),
      this.db
        .select({
          id: sessionCoffee.sessionId,
          total: count(),
          mine: sql<number>`count(*) filter (where ${eq(sheets.memberId, member.id)})`.mapWith(
            Number,
          ),
        })
        .from(sheets)
        .innerJoin(sessionCoffee, eq(sessionCoffee.id, sheets.coffeeId))
        .where(and(inArray(sessionCoffee.sessionId, ids), isNotNull(sheets.lockedAt)))
        .groupBy(sessionCoffee.sessionId),
    ]);

    return {
      items: items.map(({ session, cupperId }) => {
        const of = <T extends { id: string }>(list: T[]) => list.find((x) => x.id === session.id);
        const coffeeCount = of(coffees)?.total ?? 0;
        return {
          id: session.id,
          name: session.name,
          status: session.status,
          createdAt: session.createdAt.toISOString(),
          kind: session.kind,
          category: session.category,
          heldAt: session.heldAt?.toISOString() ?? null,
          waitsForCodes: session.kind === 'double' && session.swappedAt === null,
          isHelper: session.helperId === member.id,
          isHost: session.hostId === member.id,
          coffees: coffeeCount,
          locked: of(locked)?.total ?? 0,
          expected: coffeeCount * (of(cuppers)?.total ?? 0),
          mineLeft: cupperId ? coffeeCount - (of(locked)?.mine ?? 0) : null,
        };
      }),
      nextCursor: last && rows.length > limit ? cursorOf(last) : null,
    };
  }

  async detail(id: string, member: Member): Promise<SessionDetail> {
    const session = await this.visible(id, member);
    const [coffees, helper, cuppers, mine, corrections, roasts] = await Promise.all([
      this.coffeesOf(id),
      this.helperOf(session, member),
      this.db
        .select({
          id: user.id,
          name: user.name,
          locked: count(sheets.lockedAt),
          ...leftOutFields,
        })
        .from(sessionCupper)
        .innerJoin(user, eq(user.id, sessionCupper.memberId))
        .leftJoin(leaver, eq(leaver.id, sessionCupper.leftOutBy))
        .leftJoin(sessionCoffee, eq(sessionCoffee.sessionId, sessionCupper.sessionId))
        .leftJoin(
          sheets,
          and(eq(sheets.coffeeId, sessionCoffee.id), eq(sheets.memberId, sessionCupper.memberId)),
        )
        .where(eq(sessionCupper.sessionId, id))
        .groupBy(user.id, user.name, sessionCupper.sessionId, sessionCupper.memberId, leaver.name)
        .orderBy(asc(user.name), asc(user.id)),
      this.db
        .select({ row: sheets })
        .from(sheets)
        .innerJoin(sessionCoffee, eq(sessionCoffee.id, sheets.coffeeId))
        .where(and(eq(sessionCoffee.sessionId, id), eq(sheets.memberId, member.id))),
      this.openCorrections(id),
      this.roasts.onTable(id),
    ]);
    const isHost = session.hostId === member.id;
    // The one place that decides who may know the names.
    const isDone = session.status === 'revealed';
    const maySeeNames = isDone || session.kind === 'open' || (isHost && session.kind === 'blind');
    // Each of these two knows one half, and neither half says which name has which code.
    const isTagged = session.kind === 'double' && !isDone;
    const tagged = coffees
      .map((coffee) => ({ ...coffee, tag: coffee.tag ?? '' }))
      .toSorted((a, b) => a.tag.localeCompare(b.tag, 'en', { numeric: true }));
    return {
      id: session.id,
      name: session.name,
      status: session.status,
      revealedAt: session.revealedAt?.toISOString() ?? null,
      kind: session.kind,
      category: session.category,
      heldAt: session.heldAt?.toISOString() ?? null,
      isHost,
      helper,
      nameTags:
        isTagged && isHost
          ? tagged.map(({ id: coffeeId, tag, name, origin, process, lotId }) => ({
              tag,
              identity: { name, origin, process, lotId },
              roast: roasts.get(coffeeId) ?? null,
            }))
          : null,
      codeTags: isTagged && helper?.isMe ? tagged.map(({ tag, code }) => ({ tag, code })) : null,
      protocol: protocolOf(await this.forms.book(), session),
      recipe: session.recipe,
      describes: session.describes,
      coffees: coffees.map(({ id: coffeeId, code, name, origin, process, lotId, pouredAt }) => ({
        id: coffeeId,
        code,
        identity: maySeeNames ? { name, origin, process, lotId } : null,
        roast: (maySeeNames && roasts.get(coffeeId)) || null,
        pouredAt: pouredAt?.toISOString() ?? null,
      })),
      cuppers: cuppers.map(({ role, leftOutAt, leftOutReason, leftOutBy, ...cupper }) => ({
        ...cupper,
        isGuest: role === 'guest',
        leftOut: leftOutOf({ leftOutAt, leftOutReason, leftOutBy }),
        asks: corrections.flatMap(({ id: askId, coffeeId, cupperId, reason, isAsked }) =>
          isHost && isAsked && cupperId === cupper.id ? { id: askId, coffeeId, reason } : [],
        ),
      })),
      mySheets: cuppers.some((cupper) => cupper.id === member.id)
        ? coffees.map((coffee) => {
            const row = mine.find((m) => m.row.coffeeId === coffee.id)?.row;
            const change = corrections.find(
              (c) => c.coffeeId === coffee.id && c.cupperId === member.id,
            );
            return {
              coffeeId: coffee.id,
              sheet: row?.sheet ?? null,
              notes: row?.notes ?? [],
              description: row?.description ?? null,
              revision: row?.revision ?? 0,
              total: row?.total ?? null,
              correction: change ? (change.isAsked ? 'asked' : 'opened') : null,
            };
          })
        : null,
    };
  }

  /** Saves an unfinished or finished sheet. Sending the same save twice is safe. */
  async save(id: string, coffeeId: string, member: Member, input: SaveSheet): Promise<SavedSheet> {
    // Read before the transaction. A version that a table uses never changes.
    const forms = await this.forms.book();
    return this.db.transaction(async (tx) => {
      const { session, current } = await this.openSheet(tx, id, coffeeId, member);
      const protocol = protocolOf(forms, session);
      check(protocol, input.sheet);
      const { sheet, notes, description } = input;
      if (description && !session.describes) {
        throw new UnprocessableEntityException('The coffees are not described at this table');
      }
      // An older phone app sends no description, and then the saved one stays.
      const content = { sheet, notes, ...(description ? { description } : {}) };
      if (!current) {
        if (input.revision !== 0) throw stale();
        const [added] = await tx
          .insert(sheets)
          .values({ id: randomUUID(), coffeeId, memberId: member.id, ...content, revision: 1 })
          .onConflictDoNothing()
          .returning({ revision: sheets.revision });
        if (!added) throw stale();
        return added;
      }
      if (current.revision !== input.revision) {
        const isRepeat =
          current.revision === input.revision + 1 &&
          isDeepStrictEqual(
            {
              sheet: current.sheet,
              notes: current.notes,
              ...(description ? { description: current.description } : {}),
            },
            content,
          );
        if (isRepeat) return { revision: current.revision };
        throw stale();
      }
      const revision = current.revision + 1;
      await tx
        .update(sheets)
        .set({ ...content, revision })
        .where(eq(sheets.id, current.id));
      return { revision };
    });
  }

  /** Makes a sheet final. Locking it again gives the same answer. */
  async lock(id: string, coffeeId: string, member: Member, revision: number): Promise<LockedSheet> {
    const forms = await this.forms.book();
    return this.db.transaction(async (tx) => {
      const { session, current } = await this.openSheet(tx, id, coffeeId, member, true);
      if (current?.total != null) return { total: current.total };
      if (!current || current.revision !== revision) throw stale();
      const score = check(protocolOf(forms, session), current.sheet);
      if (score.status !== 'complete') {
        throw new UnprocessableEntityException(`Not finished: ${score.missing.join(', ')}`);
      }
      await tx
        .update(sheets)
        .set({ total: score.total, lockedAt: new Date() })
        .where(eq(sheets.id, current.id));
      return { total: score.total };
    });
  }

  /** Shows the names to everyone and closes the scoring. Open sheets are left out. */
  async reveal(id: string, member: Member): Promise<void> {
    await this.db.transaction(async (tx) => {
      const session = await this.hosted(tx, id, member);
      if (session.status === 'revealed') return;
      const locked = await this.countLocked(tx, id);
      if (locked === 0) throw new ConflictException('Nobody has locked a sheet yet');
      await tx
        .update(cuppingSession)
        .set({ status: 'revealed', revealedAt: new Date() })
        .where(eq(cuppingSession.id, id));
    });
  }

  async change(id: string, member: Member, change: SessionChange): Promise<void> {
    await this.db.transaction(async (tx) => {
      await this.hosted(tx, id, member);
      const { name, category, heldAt } = change;
      await tx
        .update(cuppingSession)
        .set({ name, category, heldAt: heldAt ? new Date(heldAt) : null })
        .where(eq(cuppingSession.id, id));
    });
  }

  /** The helper put the codes on. Saying it twice keeps the first time. */
  async swapped(id: string, member: Member): Promise<void> {
    const [found] = await this.db
      .update(cuppingSession)
      .set({ swappedAt: sql`coalesce(${cuppingSession.swappedAt}, now())` })
      .where(and(eq(cuppingSession.id, id), eq(cuppingSession.helperId, member.id)))
      .returning({ id: cuppingSession.id });
    if (!found) throw notFound();
  }

  /** Only for a session made by mistake: scores that are locked are never thrown away. */
  async remove(id: string, member: Member): Promise<void> {
    await this.db.transaction(async (tx) => {
      await this.hosted(tx, id, member);
      const [corrected] = await tx
        .select({ id: correction.id })
        .from(correction)
        .innerJoin(sheets, eq(sheets.id, correction.sheetId))
        .innerJoin(sessionCoffee, eq(sessionCoffee.id, sheets.coffeeId))
        .where(eq(sessionCoffee.sessionId, id))
        .limit(1);
      if (corrected || (await this.countLocked(tx, id)) > 0) {
        throw new ConflictException('This session already has locked scores');
      }
      const guests = await tx
        .select({ id: user.id })
        .from(sessionCupper)
        .innerJoin(user, eq(user.id, sessionCupper.memberId))
        .where(and(eq(sessionCupper.sessionId, id), eq(user.role, 'guest')));
      await tx.delete(cuppingSession).where(eq(cuppingSession.id, id));
      // A guest belongs to one table, and goes with it.
      if (guests.length > 0) {
        await tx.delete(user).where(
          and(
            inArray(
              user.id,
              guests.map((guest) => guest.id),
            ),
            eq(user.role, 'guest'),
          ),
        );
      }
    });
  }

  /**
   * Keeps the scores of one cupper out of every average, or counts them again with null.
   * Anyone at the table sees who did it and why, also after the reveal.
   */
  async leaveOut(id: string, cupperId: string, member: Member, reason: string | null) {
    await this.db.transaction(async (tx) => {
      await this.hosted(tx, id, member);
      const [found] = await tx
        .update(sessionCupper)
        .set(
          reason === null
            ? { leftOutAt: null, leftOutReason: null, leftOutBy: null }
            : { leftOutAt: new Date(), leftOutReason: reason, leftOutBy: member.id },
        )
        .where(and(eq(sessionCupper.sessionId, id), eq(sessionCupper.memberId, cupperId)))
        .returning({ id: sessionCupper.memberId });
      if (!found) throw new NotFoundException('This cupper is not at this table');
    });
  }

  async results(id: string, member: Member): Promise<SessionResults> {
    const session = await this.visible(id, member);
    if (session.status !== 'revealed') {
      throw new ConflictException('The coffees are not revealed yet');
    }
    const [coffees, cuppers, scores, corrections] = await Promise.all([
      this.coffeesOf(id),
      this.db
        .select({ id: user.id, name: user.name, ...leftOutFields })
        .from(sessionCupper)
        .innerJoin(user, eq(user.id, sessionCupper.memberId))
        .leftJoin(leaver, eq(leaver.id, sessionCupper.leftOutBy))
        .where(eq(sessionCupper.sessionId, id))
        .orderBy(asc(user.name), asc(user.id)),
      this.db
        .select({
          coffeeId: sheets.coffeeId,
          cupperId: sheets.memberId,
          total: sheets.total,
          notes: sheets.notes,
          sheet: sheets.sheet,
          description: sheets.description,
        })
        .from(sheets)
        .innerJoin(sessionCoffee, eq(sessionCoffee.id, sheets.coffeeId))
        .where(and(eq(sessionCoffee.sessionId, id), isNotNull(sheets.lockedAt))),
      this.db
        .select({
          id: correction.id,
          coffeeId: sheets.coffeeId,
          cupperId: sheets.memberId,
          reason: correction.reason,
          before: correction.total,
          openedAt: correction.openedAt,
          openedBy: user.name,
        })
        .from(correction)
        .innerJoin(sheets, eq(sheets.id, correction.sheetId))
        .innerJoin(sessionCoffee, eq(sessionCoffee.id, sheets.coffeeId))
        .leftJoin(user, eq(user.id, correction.openedBy))
        .where(and(eq(sessionCoffee.sessionId, id), isNotNull(correction.openedAt)))
        .orderBy(asc(correction.openedAt), asc(correction.id)),
    ]);
    const ranking = rankCoffees(
      coffees,
      cuppers.map(({ role, leftOutAt, leftOutReason, leftOutBy, ...cupper }) => {
        const leftOut = leftOutOf({ leftOutAt, leftOutReason, leftOutBy });
        return {
          ...cupper,
          isBlind: !leftOut && (session.kind !== 'blind' || cupper.id !== session.hostId),
          isGuest: role === 'guest',
          leftOut,
        };
      }),
      scores.map((score) => ({ ...score, total: score.total ?? 0 })),
    );
    const isSameSheet = (a: { coffeeId: string; cupperId: string }, b: typeof a) =>
      a.coffeeId === b.coffeeId && a.cupperId === b.cupperId;
    return {
      kind: session.kind,
      ...ranking,
      corrections: corrections.map(({ openedAt, ...change }, index) => {
        // The same sheet can be corrected twice: then this one ended where the next began.
        const next = corrections.slice(index + 1).find((later) => isSameSheet(later, change));
        const now = scores.find((score) => isSameSheet(score, change));
        return {
          ...change,
          after: next?.before ?? now?.total ?? null,
          openedAt: (openedAt as Date).toISOString(),
        };
      }),
    };
  }

  /** What waits for the host, and what is open again and not locked yet. */
  private openCorrections(id: string) {
    return this.db
      .select({
        id: correction.id,
        coffeeId: sheets.coffeeId,
        cupperId: sheets.memberId,
        reason: correction.reason,
        isAsked: sql<boolean>`${correction.openedAt} is null`,
      })
      .from(correction)
      .innerJoin(sheets, eq(sheets.id, correction.sheetId))
      .innerJoin(sessionCoffee, eq(sessionCoffee.id, sheets.coffeeId))
      .where(
        and(
          eq(sessionCoffee.sessionId, id),
          or(isNull(correction.openedAt), isNull(sheets.lockedAt)),
        ),
      )
      .orderBy(asc(correction.askedAt), asc(correction.id));
  }

  /** Looks up the coffees that come from the list of lots. */
  private async identify(
    tx: Tx,
    coffees: NewCoffee[],
  ): Promise<(CoffeeIdentity & { roastId: string | null })[]> {
    const ids = coffees.flatMap((coffee) => ('lotId' in coffee ? coffee.lotId : []));
    const lots = await tx.select().from(lot).where(inArray(lot.id, ids));
    const roastIds = coffees.flatMap((coffee) => ('lotId' in coffee && coffee.roastId) || []);
    const roasts = await tx.select().from(sampleRoast).where(inArray(sampleRoast.id, roastIds));
    return coffees.map((coffee) => {
      if (!('lotId' in coffee)) return { ...coffee, lotId: null, roastId: null };
      const { roastId } = coffee;
      if (roastId && roasts.find(({ id }) => id === roastId)?.lotId !== coffee.lotId) {
        throw new BadRequestException('One of the roasts does not exist');
      }
      const found = lots.find(({ id }) => id === coffee.lotId);
      if (!found) throw new BadRequestException('One of the lots does not exist');
      const { id: lotId, name, region, place, process } = found;
      return { name, origin: region || place, process, lotId, roastId };
    });
  }

  private async helperOf(
    { helperId, swappedAt }: SessionRow,
    member: Member,
  ): Promise<SessionDetail['helper']> {
    if (!helperId) return null;
    const [found] = await this.db
      .select({ id: user.id, name: user.name })
      .from(user)
      .where(eq(user.id, helperId));
    return (
      (found && {
        ...found,
        isMe: helperId === member.id,
        doneAt: swappedAt?.toISOString() ?? null,
      }) ??
      null
    );
  }

  private coffeesOf(id: string) {
    return this.db
      .select()
      .from(sessionCoffee)
      .where(eq(sessionCoffee.sessionId, id))
      .orderBy(asc(sessionCoffee.position));
  }

  /** Someone who does not belong here learns nothing, not even that it exists. */
  private async visible(id: string, member: Member): Promise<SessionRow> {
    const [found] = await this.db
      .select({ session: cuppingSession, cupperId: sessionCupper.memberId })
      .from(cuppingSession)
      .leftJoin(
        sessionCupper,
        and(eq(sessionCupper.sessionId, cuppingSession.id), eq(sessionCupper.memberId, member.id)),
      )
      .where(and(eq(cuppingSession.id, id), isPartOf(member)));
    if (!found) throw notFound();
    return found.session;
  }

  /** Holds the session until the change is done, so nobody saves during a reveal. */
  async hosted(tx: Tx, id: string, member: Member): Promise<SessionRow> {
    const [session] = await tx
      .select()
      .from(cuppingSession)
      .where(and(eq(cuppingSession.id, id), eq(cuppingSession.hostId, member.id)))
      .for('update');
    if (!session) throw notFound();
    return session;
  }

  async openSheet(tx: Tx, id: string, coffeeId: string, member: Member, mayBeLocked = false) {
    const [session] = await tx
      .select()
      .from(cuppingSession)
      .where(eq(cuppingSession.id, id))
      .for('share');
    const [place] = await tx
      .select({ id: sessionCoffee.id })
      .from(sessionCoffee)
      .innerJoin(sessionCupper, eq(sessionCupper.sessionId, sessionCoffee.sessionId))
      .where(
        and(
          eq(sessionCoffee.id, coffeeId),
          eq(sessionCoffee.sessionId, id),
          eq(sessionCupper.memberId, member.id),
        ),
      );
    if (!session || !place) throw notFound();
    const [current] = await tx
      .select()
      .from(sheets)
      .where(and(eq(sheets.coffeeId, coffeeId), eq(sheets.memberId, member.id)))
      .for('update');
    const isLocked = current?.lockedAt != null;
    if (isLocked && !mayBeLocked) throw closed('This sheet is locked');
    if (session.status !== 'scoring' && !isLocked) throw closed('The scoring is closed');
    return { session, current };
  }

  private async countLocked(tx: Tx, id: string): Promise<number> {
    const [found] = await tx
      .select({ total: count() })
      .from(sheets)
      .innerJoin(sessionCoffee, eq(sessionCoffee.id, sheets.coffeeId))
      .where(and(eq(sessionCoffee.sessionId, id), isNotNull(sheets.lockedAt)));
    return found?.total ?? 0;
  }
}

const stale = () => new ConflictException('This sheet was changed on another device');
