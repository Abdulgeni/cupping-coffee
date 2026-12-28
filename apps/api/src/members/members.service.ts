import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type {
  AcceptInvite,
  CreatedInvite,
  Invite,
  InvitePage,
  Member,
  MemberPage,
  NewInvite,
  NewPassword,
  PageQuery,
  PasswordLink,
  PasswordOwner,
  Role,
} from '@addis/contracts';
import {
  ConflictException,
  ForbiddenException,
  GoneException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, gt, inArray, isNotNull, isNull, ne } from 'drizzle-orm';
import type { Auth } from '../auth/auth.js';
import { guessKey } from '../auth/guess-limit.js';
import type { Db } from '../db/client.js';
import {
  account,
  cuppingSession,
  invite,
  passwordLink,
  rateLimit,
  session,
  user,
} from '../db/schema.js';
import { AUTH, DB } from '../tokens.js';

type Tx = Pick<Db, 'select' | 'insert' | 'update' | 'delete'>;

const INVITE_DAYS = 7;
const PASSWORD_LINK_DAYS = 1;

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000);
const newToken = () => randomBytes(32).toString('base64url');
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const memberFields = { id: user.id, name: user.name, email: user.email, role: user.role };
/** Only for rows of the team: every query that reads them leaves the guests out. */
const asMember = <T extends { role: Role | 'guest' }>(row: T) => ({
  ...row,
  role: row.role as Role,
});
const toInvite = (row: typeof invite.$inferSelect): Invite => ({
  id: row.id,
  email: row.email,
  role: row.role,
  expiresAt: row.expiresAt.toISOString(),
});

const tooOld = () => new GoneException('This link was used, cancelled or is too old');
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
      .where(
        and(
          isNull(user.leftAt),
          ne(user.role, 'guest'),
          cursor ? gt(user.email, cursor) : undefined,
        ),
      )
      .orderBy(asc(user.email))
      .limit(limit + 1);
    return toPage(rows.map(asMember), limit, (m) => m.email);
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
    const token = newToken();
    return this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ id: user.id })
        .from(user)
        .where(and(eq(user.email, email), isNull(user.leftAt)));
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
          expiresAt: inDays(INVITE_DAYS),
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
    if (!row) throw tooOld();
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
      if (!used) throw tooOld();
      return this.insertMember(tx, { name, email: used.email, role: used.role, passwordHash });
    });
  }

  async changeRole(id: string, role: Role, by: Member): Promise<void> {
    await this.db.transaction(async (tx) => {
      const member = await this.lockMember(tx, id, by);
      if (member.role === role) return;
      await tx.update(user).set({ role }).where(eq(user.id, id));
      if (member.role === 'admin') await this.closeLinksOf(tx, id);
    });
  }

  /** Ends every login at once. The scores of the person stay in the old results. */
  async removeMember(id: string, by: Member): Promise<void> {
    await this.db.transaction(async (tx) => {
      const member = await this.lockMember(tx, id, by);
      await tx.update(user).set({ leftAt: new Date() }).where(eq(user.id, id));
      await tx.delete(account).where(eq(account.userId, id));
      await tx.delete(session).where(eq(session.userId, id));
      await tx.delete(passwordLink).where(eq(passwordLink.userId, id));
      if (member.role === 'admin') await this.closeLinksOf(tx, id);
      // Only a host can reveal, so an open session needs one who is still here.
      await tx
        .update(cuppingSession)
        .set({ hostId: by.id })
        .where(and(eq(cuppingSession.hostId, id), eq(cuppingSession.status, 'scoring')));
    });
  }

  /** Making a second link for the same person ends the first one. */
  async createPasswordLink(id: string, by: Member): Promise<PasswordLink> {
    const token = newToken();
    const link = { tokenHash: hashToken(token), expiresAt: inDays(PASSWORD_LINK_DAYS) };
    await this.db.transaction(async (tx) => {
      await this.lockMember(tx, id, by);
      await tx
        .insert(passwordLink)
        .values({ userId: id, ...link })
        .onConflictDoUpdate({ target: passwordLink.userId, set: link });
    });
    return { token, expiresAt: link.expiresAt.toISOString() };
  }

  async findPasswordLink(token: string): Promise<PasswordOwner> {
    const [owner] = await this.db
      .select({ name: user.name, email: user.email })
      .from(passwordLink)
      .innerJoin(user, eq(user.id, passwordLink.userId))
      .where(
        and(eq(passwordLink.tokenHash, hashToken(token)), gt(passwordLink.expiresAt, new Date())),
      );
    if (!owner) throw tooOld();
    return owner;
  }

  /** Whoever knew the old password is signed out everywhere. */
  async setPassword({ token, password }: NewPassword): Promise<void> {
    const { email } = await this.findPasswordLink(token);
    const passwordHash = await this.hashPassword(password);
    await this.db.transaction(async (tx) => {
      const [used] = await tx
        .delete(passwordLink)
        .where(eq(passwordLink.tokenHash, hashToken(token)))
        .returning({ userId: passwordLink.userId });
      if (!used) throw tooOld();
      await this.savePassword(tx, used.userId, passwordHash);
      await tx.delete(session).where(eq(session.userId, used.userId));
      // The wrong tries from before must not block the new password.
      await tx.delete(rateLimit).where(eq(rateLimit.key, guessKey(email)));
    });
  }

  /** Makes the first admin, or gives an existing admin a new password. */
  async setOwner(owner: { name: string; email: string; password: string }) {
    const passwordHash = await this.hashPassword(owner.password);
    return this.db.transaction(async (tx) => {
      const admins = await tx
        .select(memberFields)
        .from(user)
        .where(and(eq(user.role, 'admin'), isNull(user.leftAt)));
      const existing = admins.find((admin) => admin.email === owner.email);
      if (admins.length > 0 && !existing) return 'taken' as const;
      if (!existing) {
        await this.insertMember(tx, { ...owner, role: 'admin', passwordHash });
        return 'created' as const;
      }
      await this.savePassword(tx, existing.id, passwordHash);
      await tx.delete(session).where(eq(session.userId, existing.id));
      return 'updated' as const;
    });
  }

  /**
   * Holds both people until the change is done. The admin has to be an admin still, and
   * cannot be the one who is changed, so the lab always keeps at least one admin.
   */
  private async lockMember(tx: Tx, id: string, by: Member): Promise<{ role: Role }> {
    if (id === by.id) throw new ConflictException('Another admin has to do this for you');
    const rows = await tx
      .select({ id: user.id, role: user.role })
      .from(user)
      .where(and(inArray(user.id, [id, by.id]), isNull(user.leftAt)))
      .orderBy(asc(user.id))
      .for('update');
    if (rows.find((row) => row.id === by.id)?.role !== 'admin') {
      throw new ForbiddenException('Your role does not allow this');
    }
    const member = rows.find((row) => row.id === id);
    // A guest is not in the team, so nobody can make one an admin or give one a password.
    if (!member || member.role === 'guest') {
      throw new NotFoundException('This person is not in the team');
    }
    return { role: member.role };
  }

  /** Somebody who is no longer an admin may still know the links they made. */
  private async closeLinksOf(tx: Tx, adminId: string) {
    await tx.delete(invite).where(and(eq(invite.invitedBy, adminId), isNull(invite.acceptedAt)));
    await tx.delete(passwordLink);
  }

  private async hashPassword(password: string) {
    return (await this.auth.$context).password.hash(password);
  }

  /** Also lets somebody back in who left. Their old scores are theirs again. */
  private async insertMember(
    tx: Tx,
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
      .onConflictDoUpdate({
        target: user.email,
        set: { name: member.name, role: member.role, leftAt: null },
        setWhere: isNotNull(user.leftAt),
      })
      .returning(memberFields);
    if (!row) throw new ConflictException('This person is already in the team');
    await this.savePassword(tx, row.id, member.passwordHash);
    return asMember(row);
  }

  private async savePassword(tx: Tx, userId: string, password: string) {
    await tx
      .insert(account)
      .values({ id: randomUUID(), providerId: 'credential', accountId: userId, userId, password })
      .onConflictDoUpdate({ target: [account.providerId, account.accountId], set: { password } });
  }
}
