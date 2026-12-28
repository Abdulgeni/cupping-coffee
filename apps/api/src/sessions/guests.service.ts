import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { GuestLink, GuestTable, Member, NewGuest } from '@addis/contracts';
import {
  ConflictException,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, count, eq, gt, inArray, isNull, or, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import {
  cuppingSession,
  guestLink,
  rateLimit,
  scoreSheet,
  sessionCupper,
  user,
} from '../db/schema.js';
import { DB, WEB_URL } from '../tokens.js';
import { closed, SessionsService, type Tx } from './sessions.service.js';

/** A guest can look at the results for two weeks after the reveal. */
const AFTER_REVEAL_MS = 14 * 24 * 60 * 60_000;
/** Most tables have a few guests. This keeps a mistake from filling the panel. */
const MAX_GUESTS = 20;
/** Wrong links for the whole site. A link has 256 random bits, so this only spares the database. */
const WINDOW_MS = 10 * 60_000;
const MAX_WRONG = 100;
const WRONG_KEY = 'guest-links';

const newToken = () => randomBytes(32).toString('base64url');
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class GuestsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(WEB_URL) private readonly webUrl: string,
    @Inject(SessionsService) private readonly sessions: SessionsService,
  ) {}

  /** The guest behind a link, while the link still works. */
  async find(token: string | undefined): Promise<(Member & { sessionId: string }) | null> {
    if (!token || token.length > 100) return null;
    const [found] = await this.db
      .select({ id: user.id, name: user.name, email: user.email, sessionId: guestLink.sessionId })
      .from(guestLink)
      .innerJoin(user, eq(user.id, guestLink.userId))
      .innerJoin(cuppingSession, eq(cuppingSession.id, guestLink.sessionId))
      .where(
        and(
          eq(guestLink.tokenHash, hashToken(token)),
          eq(user.role, 'guest'),
          isNull(user.leftAt),
          or(
            eq(cuppingSession.status, 'scoring'),
            gt(cuppingSession.revealedAt, new Date(Date.now() - AFTER_REVEAL_MS)),
          ),
        ),
      );
    // A guest is a cupper at one table. The guard keeps every other route closed.
    return found ? { ...found, role: 'cupper', isGuest: true } : null;
  }

  async tableOf(guestId: string): Promise<string | null> {
    const [found] = await this.db
      .select({ sessionId: guestLink.sessionId })
      .from(guestLink)
      .where(eq(guestLink.userId, guestId));
    return found?.sessionId ?? null;
  }

  /**
   * Opens the table of a link. Wrong links are counted, and too many are refused for a while.
   * A good link always opens, so nobody can shut the guests out by guessing.
   */
  async enter(token: string): Promise<GuestTable> {
    const guest = await this.find(token);
    if (guest) return { sessionId: guest.sessionId };
    const now = Date.now();
    const isOver = sql`${rateLimit.lastRequest} < ${now - WINDOW_MS}`;
    const [wrong] = await this.db
      .insert(rateLimit)
      .values({ id: randomUUID(), key: WRONG_KEY, count: 1, lastRequest: now })
      .onConflictDoUpdate({
        target: rateLimit.key,
        set: {
          count: sql`case when ${isOver} then 1 else ${rateLimit.count} + 1 end`,
          lastRequest: sql`case when ${isOver} then ${now} else ${rateLimit.lastRequest} end`,
        },
      })
      .returning({ count: rateLimit.count });
    if (wrong && wrong.count > MAX_WRONG) {
      throw new HttpException('Too many wrong links. Try again in ten minutes.', 429);
    }
    throw new NotFoundException('This link does not work. Ask the host for a new one.');
  }

  /** Adds somebody from outside to the panel. Sending it again gives a new link. */
  async add(sessionId: string, host: Member, { id = randomUUID(), name }: NewGuest) {
    return this.db.transaction(async (tx) => {
      const session = await this.open(tx, sessionId, host);
      const [known] = await tx
        .select({ sessionId: guestLink.sessionId, role: user.role })
        .from(user)
        .leftJoin(guestLink, eq(guestLink.userId, user.id))
        .where(eq(user.id, id));
      if (known) {
        // The same host sent it again because the first answer got lost.
        if (known.role === 'guest' && known.sessionId === session.id) {
          return this.link(tx, session.id, id);
        }
        throw new ConflictException('This guest already exists');
      }
      const [guests] = await tx
        .select({ total: count() })
        .from(guestLink)
        .where(eq(guestLink.sessionId, session.id));
      if ((guests?.total ?? 0) >= MAX_GUESTS) {
        throw new ConflictException(`A table can have ${MAX_GUESTS} guests`);
      }
      await tx.insert(user).values({
        id,
        name,
        // Nobody can sign in with it: a guest has no password and no Google account.
        email: `guest-${id}@guests.invalid`,
        role: 'guest',
      });
      await tx.insert(sessionCupper).values({ sessionId: session.id, memberId: id });
      return this.link(tx, session.id, id);
    });
  }

  /** A new link for a guest who lost theirs. The old one stops working. */
  async renew(sessionId: string, guestId: string, host: Member): Promise<GuestLink> {
    return this.db.transaction(async (tx) => {
      const session = await this.open(tx, sessionId, host);
      await this.guestOf(tx, session.id, guestId);
      return this.link(tx, session.id, guestId);
    });
  }

  /** Only for a guest who scored nothing yet. */
  async remove(sessionId: string, guestId: string, host: Member): Promise<void> {
    await this.db.transaction(async (tx) => {
      const session = await this.open(tx, sessionId, host);
      await this.guestOf(tx, session.id, guestId);
      const [scored] = await tx
        .select({ id: scoreSheet.id })
        .from(scoreSheet)
        .where(eq(scoreSheet.memberId, guestId))
        .limit(1);
      if (scored) throw new ConflictException('This guest has scored already');
      await tx
        .delete(sessionCupper)
        .where(and(eq(sessionCupper.sessionId, session.id), eq(sessionCupper.memberId, guestId)));
      await tx.delete(user).where(eq(user.id, guestId));
    });
  }

  /** The guests of a session that is being deleted. Their scores were never locked. */
  static async forget(tx: Tx, guestIds: string[]) {
    if (guestIds.length === 0) return;
    await tx.delete(user).where(and(inArray(user.id, guestIds), eq(user.role, 'guest')));
  }

  private async open(tx: Tx, sessionId: string, host: Member) {
    const session = await this.sessions.hosted(tx, sessionId, host);
    if (session.status === 'revealed') throw closed('The scoring is closed');
    return session;
  }

  private async guestOf(tx: Tx, sessionId: string, guestId: string) {
    const [found] = await tx
      .select({ id: guestLink.userId })
      .from(guestLink)
      .where(and(eq(guestLink.userId, guestId), eq(guestLink.sessionId, sessionId)));
    if (!found) throw new NotFoundException('This guest does not exist');
  }

  private async link(tx: Tx, sessionId: string, guestId: string): Promise<GuestLink> {
    const token = newToken();
    await tx
      .insert(guestLink)
      .values({ userId: guestId, sessionId, tokenHash: hashToken(token) })
      .onConflictDoUpdate({
        target: guestLink.userId,
        set: { tokenHash: hashToken(token), createdAt: new Date() },
      });
    const [guest] = await tx.select({ name: user.name }).from(user).where(eq(user.id, guestId));
    return {
      id: guestId,
      name: guest?.name ?? '',
      token,
      // The secret goes after #, so no server and no log ever sees it in an address.
      link: `${this.webUrl}/guest#${token}`,
    };
  }
}
