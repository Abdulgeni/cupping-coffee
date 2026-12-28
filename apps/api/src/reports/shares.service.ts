import { createHash, randomBytes, randomUUID } from 'node:crypto';
import {
  type Member,
  MemberSchema,
  SHARE_DAYS,
  type SharedReport,
  type ShareLink,
  type ShareState,
  sayDescribed,
} from '@addis/contracts';
import { HttpException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, gt, inArray, isNull, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { rateLimit, reportLink, sessionCoffee, user } from '../db/schema.js';
import { SessionsService } from '../sessions/sessions.service.js';
import { DB, SHARE_CVA, WEB_URL } from '../tokens.js';
import { PROCESS } from './brand.js';
import { coffeeReport, type ReportInput, reportLines } from './coffee-report.js';
import { ReportService } from './report.service.js';

const DAY_MS = 24 * 60 * 60_000;
/** Drawing a PDF takes work, so one link draws only so many in a while. */
const WINDOW_MS = 10 * 60_000;
const MAX_PDFS = 20;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const gone = () => new NotFoundException('This link does not work. Ask for a new one.');

/** Links for buyers: one coffee of one table, read-only, without an account. */
@Injectable()
export class SharesService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(WEB_URL) private readonly webUrl: string,
    @Inject(SHARE_CVA) private readonly shareCva: boolean,
    @Inject(SessionsService) private readonly sessions: SessionsService,
    @Inject(ReportService) private readonly reports: ReportService,
  ) {}

  async state(sessionId: string, coffeeId: string, member: Member): Promise<ShareState> {
    const { protocol } = await this.seen(sessionId, coffeeId, member);
    const [found] = await this.db
      .select({
        madeBy: user.name,
        madeAt: reportLink.createdAt,
        expiresAt: reportLink.expiresAt,
      })
      .from(reportLink)
      .innerJoin(user, eq(user.id, reportLink.madeBy))
      .where(and(eq(reportLink.coffeeId, coffeeId), this.works()));
    return {
      share: found
        ? {
            madeBy: found.madeBy,
            madeAt: found.madeAt.toISOString(),
            expiresAt: found.expiresAt.toISOString(),
          }
        : null,
      withScores: this.withScores(protocol.id),
    };
  }

  /** Makes a link. A coffee has one at a time, so the old one stops working. */
  async make(sessionId: string, coffeeId: string, member: Member): Promise<ShareLink> {
    // Fails when there is nothing to report yet.
    await this.reports.of(sessionId, coffeeId, member);
    const token = randomBytes(32).toString('base64url');
    const createdAt = new Date();
    const expiresAt = new Date(createdAt.getTime() + SHARE_DAYS * DAY_MS);
    const values = { tokenHash: hashToken(token), madeBy: member.id, createdAt, expiresAt };
    await this.db
      .insert(reportLink)
      .values({ coffeeId, ...values })
      .onConflictDoUpdate({ target: reportLink.coffeeId, set: values });
    // The secret goes after #, so no server and no log ever sees it in an address.
    return { token, link: `${this.webUrl}/report#${token}`, expiresAt: expiresAt.toISOString() };
  }

  async remove(sessionId: string, coffeeId: string, member: Member): Promise<void> {
    await this.seen(sessionId, coffeeId, member);
    await this.db.delete(reportLink).where(eq(reportLink.coffeeId, coffeeId));
  }

  async view(token: string): Promise<SharedReport> {
    const { input, expiresAt } = await this.open(token);
    const { coffee, protocol, withScores } = input;
    const { identity } = coffee;
    return {
      name: identity.name,
      place: [PROCESS[identity.process], identity.origin].filter(Boolean).join(', '),
      facts: input.facts,
      code: coffee.code,
      cuppers: input.cuppers,
      cups: coffee.cups,
      notes: coffee.notes.slice(0, 5).map((note) => note.id),
      described: coffee.described ? sayDescribed(coffee.described) : '',
      scores: withScores
        ? {
            average: coffee.average,
            profile: protocol.sections.flatMap((section) => {
              if (section.kind !== 'scale') return [];
              const value = coffee.profile[section.id];
              const { label, min, max, step } = section;
              return value === undefined ? [] : [{ label, value, min, max, step }];
            }),
          }
        : null,
      lines: reportLines(input),
      expiresAt: expiresAt.toISOString(),
    };
  }

  async pdf(token: string): Promise<{ pdf: Buffer; name: string }> {
    const { input, coffeeId } = await this.open(token);
    await this.count(coffeeId);
    return { pdf: await coffeeReport(input), name: input.coffee.identity.name };
  }

  /** The link must be young enough, and its maker still a judge or admin of the team. */
  private works() {
    return and(
      gt(reportLink.expiresAt, new Date()),
      isNull(user.leftAt),
      inArray(user.role, ['admin', 'judge']),
    );
  }

  private async open(token: string) {
    const [found] = await this.db
      .select({
        coffeeId: reportLink.coffeeId,
        sessionId: sessionCoffee.sessionId,
        expiresAt: reportLink.expiresAt,
        maker: user,
      })
      .from(reportLink)
      .innerJoin(user, eq(user.id, reportLink.madeBy))
      .innerJoin(sessionCoffee, eq(sessionCoffee.id, reportLink.coffeeId))
      .where(and(eq(reportLink.tokenHash, hashToken(token)), this.works()));
    if (!found) throw gone();
    const { coffeeId, sessionId, expiresAt, maker } = found;
    // The report shows what its maker may see, and no more.
    const viewer = MemberSchema.parse(maker);
    const input: ReportInput = await this.reports.of(sessionId, coffeeId, viewer).then(
      (known) => ({ ...known, withScores: this.withScores(known.protocol.id) }),
      () => {
        throw gone();
      },
    );
    return { input, coffeeId, expiresAt };
  }

  /** The CVA form belongs to the SCA. Its scores leave the lab only with their consent. */
  private withScores(protocolId: string) {
    return this.shareCva || !protocolId.startsWith('cva');
  }

  private async seen(sessionId: string, coffeeId: string, member: Member) {
    const session = await this.sessions.detail(sessionId, member);
    const has = session.coffees.some((coffee) => coffee.id === coffeeId);
    if (!has || !session.revealedAt) throw new NotFoundException('This coffee does not exist');
    return session;
  }

  private async count(coffeeId: string) {
    const now = Date.now();
    const isOver = sql`${rateLimit.lastRequest} < ${now - WINDOW_MS}`;
    const [row] = await this.db
      .insert(rateLimit)
      .values({ id: randomUUID(), key: `report:${coffeeId}`, count: 1, lastRequest: now })
      .onConflictDoUpdate({
        target: rateLimit.key,
        set: {
          count: sql`case when ${isOver} then 1 else ${rateLimit.count} + 1 end`,
          lastRequest: sql`case when ${isOver} then ${now} else ${rateLimit.lastRequest} end`,
        },
      })
      .returning({ count: rateLimit.count });
    if (row && row.count > MAX_PDFS) {
      throw new HttpException('Too many downloads. Try again in ten minutes.', 429);
    }
  }
}
