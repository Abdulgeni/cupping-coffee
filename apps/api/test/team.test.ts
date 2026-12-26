import { CreatedInviteSchema, MemberPageSchema, PasswordLinkSchema } from '@addis/contracts';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cuppingSession, passwordLink, user } from '../src/db/schema.js';
import { OWNER, testApp } from './helpers.js';

let t: Awaited<ReturnType<typeof testApp>>;
beforeAll(async () => {
  t = await testApp();
});
afterAll(() => t?.close());

const NEW = 'a brand new password';
const change = (id: string, role: string, cookie = t.ownerCookie) =>
  t.call('PATCH', `/v1/members/${id}`, { role }, cookie);
const remove = (id: string, cookie = t.ownerCookie) =>
  t.call('DELETE', `/v1/members/${id}`, undefined, cookie);
const invite = async (email: string, role: string, cookie = t.ownerCookie) =>
  CreatedInviteSchema.parse(
    await (await t.call('POST', '/v1/invites', { email, role }, cookie)).json(),
  );
const linkFor = async (id: string, cookie = t.ownerCookie) =>
  PasswordLinkSchema.parse(
    await (await t.call('POST', `/v1/members/${id}/password-link`, {}, cookie)).json(),
  );
const find = (token: string) => t.call('POST', '/v1/passwords/find', { token });
const setPassword = (token: string, password = NEW) =>
  t.call('POST', '/v1/passwords', { token, password });
const me = (cookie: string) => t.call('GET', '/v1/me', undefined, cookie);
const emails = async () => {
  const page = await t.call('GET', '/v1/members?limit=100', undefined, t.ownerCookie);
  return MemberPageSchema.parse(await page.json()).items.map((member) => member.email);
};
const setTable = async (cookie: string, cupperIds: string[]) => {
  const coffee = { name: 'Uraga', origin: 'Guji', process: 'natural' };
  const body = { name: 'Table', protocolId: 'cva-affective', coffees: [coffee], cupperIds };
  return t.call('POST', '/v1/sessions', body, cookie);
};

describe('only another admin', () => {
  it('can change a role, remove somebody or make a password link', async () => {
    const judge = await t.join('judge@lab.et', 'judge');
    const cupper = await t.join('cupper@lab.et', 'cupper');
    const path = `/v1/members/${cupper.id}/password-link`;
    expect((await change(cupper.id, 'admin', judge.cookie)).status).toBe(403);
    expect((await remove(cupper.id, judge.cookie)).status).toBe(403);
    expect((await t.call('POST', path, {}, judge.cookie)).status).toBe(403);

    const [owner] = await t.db.select().from(user).where(eq(user.email, OWNER.email));
    const own = owner?.id ?? '';
    expect((await change(own, 'cupper')).status).toBe(409);
    expect((await remove(own)).status).toBe(409);
    expect((await change('nobody', 'judge')).status).toBe(404);
    expect((await change(cupper.id, 'boss')).status).toBe(400);
  });
});

describe('a new role', () => {
  it('counts at once, without signing in again', async () => {
    const member = await t.join('grows@lab.et', 'cupper');
    expect((await setTable(member.cookie, [member.id])).status).toBe(403);
    expect((await change(member.id, 'judge')).status).toBe(204);
    expect((await setTable(member.cookie, [member.id])).status).toBe(201);
  });

  it('ends the links of somebody who was an admin', async () => {
    const admin = await t.join('was-admin@lab.et', 'admin');
    const cupper = await t.join('target@lab.et', 'cupper');
    const { token: inviteToken } = await invite('friend@lab.et', 'admin', admin.cookie);
    const { token } = await linkFor(cupper.id, admin.cookie);
    await change(admin.id, 'cupper');
    expect((await t.call('POST', '/v1/invites/find', { token: inviteToken })).status).toBe(410);
    expect((await setPassword(token)).status).toBe(410);
  });
});

describe('a forgotten password', () => {
  it('is replaced once, and ends the old password and every login', async () => {
    const member = await t.join('forgets@lab.et', 'cupper');
    const { token } = await linkFor(member.id);
    expect(await (await find(token)).json()).toEqual({
      name: 'forgets@lab.et',
      email: 'forgets@lab.et',
    });
    expect((await setPassword(token, 'short')).status).toBe(400);

    const answers = await Promise.all([setPassword(token), setPassword(token)]);
    expect(answers.map((a) => a.status).toSorted()).toEqual([204, 410]);
    expect((await me(member.cookie)).status).toBe(401);
    expect((await t.signIn(member.name, 'a long password', '192.0.2.50')).status).toBe(401);
    expect((await t.signIn(member.name, NEW, '192.0.2.50')).status).toBe(200);
    expect((await find(token)).status).toBe(410);
  });

  it('refuses a link that is old or was replaced, and never stores it', async () => {
    const member = await t.join('links@lab.et', 'cupper');
    const first = await linkFor(member.id);
    const second = await linkFor(member.id);
    expect((await setPassword(first.token)).status).toBe(410);
    const rows = await t.db.select().from(passwordLink).where(eq(passwordLink.userId, member.id));
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain(second.token);

    await t.db.update(passwordLink).set({ expiresAt: new Date(0) });
    expect((await find(second.token)).status).toBe(410);
    expect((await setPassword(second.token)).status).toBe(410);
  });

  it('works right after too many wrong tries', async () => {
    const member = await t.join('locked-out@lab.et', 'cupper');
    for (let i = 0; i < 21; i++) await t.signIn(member.name, 'wrong password', `192.0.2.${i}`);
    expect((await t.signIn(member.name, 'a long password', '198.51.100.1')).status).toBe(429);
    await setPassword((await linkFor(member.id)).token);
    expect((await t.signIn(member.name, NEW, '198.51.100.1')).status).toBe(200);
  });

  it('gives a password to somebody who only used Google', async () => {
    await invite('google-only@lab.et', 'cupper');
    await t.google('google-only@lab.et');
    const [member] = await t.db.select().from(user).where(eq(user.email, 'google-only@lab.et'));
    await setPassword((await linkFor(member?.id ?? '')).token);
    expect((await t.signIn('google-only@lab.et', NEW, '192.0.2.60')).status).toBe(200);
  });
});

describe('somebody who leaves', () => {
  it('is signed out everywhere and cannot come back in', async () => {
    const member = await t.join('leaves@lab.et', 'judge');
    await t.google(member.name);
    const { token } = await linkFor(member.id);
    expect((await remove(member.id)).status).toBe(204);

    expect((await me(member.cookie)).status).toBe(401);
    expect((await t.signIn(member.name, 'a long password', '192.0.2.70')).status).toBe(401);
    expect((await setPassword(token)).status).toBe(410);
    const google = await t.google(member.name);
    expect(google.to).toContain('/sign-in?error=not_invited');
    expect((await me(google.cookie)).status).toBe(401);

    expect(await emails()).not.toContain(member.name);
    expect((await setTable(t.ownerCookie, [member.id])).status).toBe(400);
    expect((await remove(member.id)).status).toBe(404);
  });

  it('leaves open sessions to the admin, and finished ones as they were', async () => {
    const member = await t.join('host@lab.et', 'judge');
    const { id: open } = (await (await setTable(member.cookie, [member.id])).json()) as {
      id: string;
    };
    const { id: old } = (await (await setTable(member.cookie, [member.id])).json()) as {
      id: string;
    };
    await t.db
      .update(cuppingSession)
      .set({ status: 'revealed', revealedAt: new Date() })
      .where(eq(cuppingSession.id, old));
    await remove(member.id);

    const detail = async (id: string) =>
      (await t.call('GET', `/v1/sessions/${id}`, undefined, t.ownerCookie)).json();
    expect(await detail(open)).toMatchObject({ isHost: true });
    expect(await detail(old)).toMatchObject({ isHost: false, cuppers: [{ name: member.name }] });
    const deleted = await t.call('DELETE', `/v1/sessions/${open}`, undefined, t.ownerCookie);
    expect(deleted.status).toBe(204);
  });

  it('can be invited again, with a password or with Google', async () => {
    const member = await t.join('returns@lab.et', 'admin');
    await remove(member.id);
    const { token } = await invite(member.name, 'cupper');
    const body = { token, name: 'Back again', password: NEW };
    const accepted = await t.call('POST', '/v1/invites/accept', body);
    expect(await accepted.json()).toMatchObject({ id: member.id, role: 'cupper' });
    expect((await t.signIn(member.name, NEW, '192.0.2.80')).status).toBe(200);

    await remove(member.id);
    await invite(member.name, 'judge');
    const { cookie } = await t.google(member.name);
    expect(await (await me(cookie)).json()).toMatchObject({ id: member.id, role: 'judge' });
    expect(await emails()).toContain(member.name);
  });

  it('can never be the last admin, even when two admins remove each other', async () => {
    const other = await t.join('rival@lab.et', 'admin');
    const third = await t.join('third@lab.et', 'admin');
    const answers = await Promise.all([
      remove(third.id, other.cookie),
      remove(other.id, third.cookie),
    ]);
    expect(answers.filter((a) => a.status === 204)).toHaveLength(1);
  });
});
