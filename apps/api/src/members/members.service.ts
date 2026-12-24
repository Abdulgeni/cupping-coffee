import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type {
  AcceptInvite,
  CreatedInvite,
  Invite,
  InvitePage,
  Member,
  MemberPage,
  NewInvite,
  PageQuery,
  Role,
} from '@addis/contracts';
import {
  ConflictException,
  GoneException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, gt, isNull } from 'drizzle-orm';
import type { Auth } from '../auth/auth.js';
import type { Db } from '../db/client.js';
import { account, invite, session, user } from '../db/schema.js';
import { AUTH, DB } from '../tokens.js';

const INVITE_DAYS = 7;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const memberFields = { id: user.id, name: user.name, email: user.email, role: user.role };
const toInvite = (row: typeof invite.$inferSelect): Invite => ({
  id: row.id,
  email: row.email,
  role: row.role,
  expiresAt: row.expiresAt.toISOString(),
});

const isOpen = () => and(isNull(invite.acceptedAt), gt(invite.expiresAt, new Date()));

function toPage<T>(rows: T[], limit: number, keyOf: (item: T) => string) {
  const items = rows.slice(0, limit);
  const last = items.at(-1);
  return { items, nextCursor: last && rows.length > limit ? keyOf(last) : null };
}

@Injectable()
export class MembersService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(AUTH) private readonly auth: Auth,
  ) {}

  async listMembers({ limit, cursor }: PageQuery): Promise<MemberPage> {
    const rows = await this.db
      .select(memberFields)
      .from(user)
      .where(cursor ? gt(user.email, cursor) : undefined)
      .orderBy(asc(user.email))
      .limit(limit + 1);
    return toPage(rows, limit, (m) => m.email);
  }

  async listInvites({ limit, cursor }: PageQuery): Promise<InvitePage> {
    const rows = await this.db
      .select()
      .from(invite)
      .where(and(isOpen(), cursor ? gt(invite.email, cursor) : undefined))
      .orderBy(asc(invite.email))
      .limit(limit + 1);
    return toPage(rows.map(toInvite), limit, (i) => i.email);
  }

  /** Inviting the same email again replaces the old link. */
  async createInvite({ email, role }: NewInvite, by: Member): Promise<CreatedInvite> {
    const token = randomBytes(32).toString('base64url');
    return this.db.transaction(async (tx) => {
      const [existing] = await tx.select({ id: user.id }).from(user).where(eq(user.email, email));
      if (existing) throw new ConflictException('This person is already in the team');
      await tx.delete(invite).where(and(eq(invite.email, email), isNull(invite.acceptedAt)));
      const [row] = await tx
        .insert(invite)
        .values({
          id: randomUUID(),
          email,
          role,
          tokenHash: hashToken(token),
          invitedBy: by.id,
          expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000),
        })
        .returning();
      if (!row) throw new Error('The invite was not saved');
      return { ...toInvite(row), token };
    });
  }

  async cancelInvite(id: string): Promise<void> {
    const removed = await this.db
      .delete(invite)
      .where(and(eq(invite.id, id), isNull(invite.acceptedAt)))
      .returning({ id: invite.id });
    if (removed.length === 0) throw new NotFoundException('This invite does not exist');
  }

  async findInvite(token: string): Promise<Invite> {
    const [row] = await this.db
      .select()
      .from(invite)
      .where(and(eq(invite.tokenHash, hashToken(token)), isOpen()));
    if (!row) throw new GoneException('This invite was used, cancelled or is too old');
    return toInvite(row);
  }

  async acceptInvite({ token, name, password }: AcceptInvite): Promise<Member> {
    const passwordHash = await this.hashPassword(password);
    return this.db.transaction(async (tx) => {
      // Marking it used and checking it in one step means a link works only once.
      const [used] = await tx
        .update(invite)
        .set({ acceptedAt: new Date() })
        .where(and(eq(invite.tokenHash, hashToken(token)), isOpen()))
        .returning();
      if (!used) throw new GoneException('This invite was used, cancelled or is too old');
      return this.insertMember(tx, { name, email: used.email, role: used.role, passwordHash });
    });
  }

  /** Makes the first admin, or gives an existing admin a new password. */
  async setOwner(owner: { name: string; email: string; password: string }) {
    const passwordHash = await this.hashPassword(owner.password);
    return this.db.transaction(async (tx) => {
      const admins = await tx.select(memberFields).from(user).where(eq(user.role, 'admin'));
      const existing = admins.find((admin) => admin.email === owner.email);
      if (admins.length > 0 && !existing) return 'taken' as const;
      if (!existing) {
        await this.insertMember(tx, { ...owner, role: 'admin', passwordHash });
        return 'created' as const;
      }
      const changed = await tx
        .update(account)
        .set({ password: passwordHash })
        .where(and(eq(account.userId, existing.id), eq(account.providerId, 'credential')))
        .returning({ id: account.id });
      if (changed.length === 0) await this.insertPassword(tx, existing.id, passwordHash);
      await tx.delete(session).where(eq(session.userId, existing.id));
      return 'updated' as const;
    });
  }

  private async hashPassword(password: string) {
    return (await this.auth.$context).password.hash(password);
  }

  private async insertMember(
    tx: Pick<Db, 'insert'>,
    member: { name: string; email: string; role: Role; passwordHash: string },
  ): Promise<Member> {
    const [row] = await tx
      .insert(user)
      .values({
        id: randomUUID(),
        name: member.name,
        email: member.email,
        role: member.role,
        emailVerified: true,
      })
      .onConflictDoNothing({ target: user.email })
      .returning(memberFields);
    if (!row) throw new ConflictException('This person is already in the team');
    await this.insertPassword(tx, row.id, member.passwordHash);
    return row;
  }

  private async insertPassword(tx: Pick<Db, 'insert'>, userId: string, password: string) {
    await tx
      .insert(account)
      .values({ id: randomUUID(), providerId: 'credential', accountId: userId, userId, password });
  }
}
