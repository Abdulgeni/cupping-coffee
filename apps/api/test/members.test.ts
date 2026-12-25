import { CreatedInviteSchema, MemberPageSchema, MemberSchema } from '@addis/contracts';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { invite, user } from '../src/db/schema.js';
import { OWNER, testApp } from './helpers.js';

let t: Awaited<ReturnType<typeof testApp>>;
beforeAll(async () => {
  t = await testApp();
});
afterAll(() => t?.close());

const PASSWORD = 'another long password';
const invited = async (email: string, role = 'cupper') =>
  CreatedInviteSchema.parse(
    await (await t.call('POST', '/v1/invites', { email, role }, t.ownerCookie)).json(),
  );
const accept = (token: string, name = 'New person') =>
  t.call('POST', '/v1/invites/accept', { token, name, password: PASSWORD });

describe('without a login', () => {
  it.each([
    ['GET', '/v1/me'],
    ['GET', '/v1/members'],
    ['GET', '/v1/protocols'],
    ['POST', '/v1/scores'],
    ['POST', '/v1/invites'],
  ])('%s %s is closed', async (method, path) => {
    expect((await t.call(method, path)).status).toBe(401);
  });

  it('nobody can sign up', async () => {
    const body = { email: 'stranger@x.et', name: 'Stranger', password: PASSWORD };
    expect((await t.call('POST', '/api/auth/sign-up/email', body)).status).toBe(400);
    expect(await t.db.select().from(user).where(eq(user.email, body.email))).toEqual([]);
  });
});

describe('password login', () => {
  it('knows who signed in', async () => {
    const me = MemberSchema.parse(
      await (await t.call('GET', '/v1/me', undefined, t.ownerCookie)).json(),
    );
    expect(me).toMatchObject({ email: OWNER.email, role: 'admin' });
  });

  it('refuses a wrong password', async () => {
    expect((await t.signIn(OWNER.email, 'not the password')).status).toBe(401);
  });

  it('stops working after signing out', async () => {
    const cookie = t.cookieOf(await t.signIn(OWNER.email, OWNER.password));
    expect((await t.call('POST', '/api/auth/sign-out', {}, cookie)).status).toBe(200);
    expect((await t.call('GET', '/v1/me', undefined, cookie)).status).toBe(401);
  });
});

describe('invites', () => {
  it('lets a person in with the invited role, once', async () => {
    const { token } = await invited('hanna@lab.et', 'judge');
    const found = await t.call('POST', '/v1/invites/find', { token });
    expect(await found.json()).toMatchObject({ email: 'hanna@lab.et', role: 'judge' });

    const answers = await Promise.all([accept(token), accept(token)]);
    expect(answers.map((a) => a.status).toSorted()).toEqual([201, 410]);
    expect((await t.signIn('hanna@lab.et', PASSWORD)).status).toBe(200);
    expect((await t.call('POST', '/v1/invites/find', { token })).status).toBe(410);
  });

  it('never stores the link itself', async () => {
    const { token, id } = await invited('secret@lab.et');
    const [row] = await t.db.select().from(invite).where(eq(invite.id, id));
    expect(JSON.stringify(row)).not.toContain(token);
  });

  it('replaces the old link when the same email is invited again', async () => {
    const first = await invited('twice@lab.et');
    const second = await invited('twice@lab.et');
    expect((await accept(first.token)).status).toBe(410);
    expect((await accept(second.token)).status).toBe(201);
  });

  it('refuses old and cancelled links', async () => {
    const old = await invited('old@lab.et');
    await t.db
      .update(invite)
      .set({ expiresAt: new Date(0) })
      .where(eq(invite.id, old.id));
    expect((await accept(old.token)).status).toBe(410);

    const cancelled = await invited('cancelled@lab.et');
    const path = `/v1/invites/${cancelled.id}`;
    expect((await t.call('DELETE', path, undefined, t.ownerCookie)).status).toBe(204);
    expect((await accept(cancelled.token)).status).toBe(410);
  });

  it('refuses to invite someone who is already here', async () => {
    const body = { email: OWNER.email, role: 'cupper' };
    expect((await t.call('POST', '/v1/invites', body, t.ownerCookie)).status).toBe(409);
  });
});

describe('roles', () => {
  it('only lets an admin see and grow the team', async () => {
    await accept((await invited('cupper@lab.et')).token);
    const cookie = t.cookieOf(await t.signIn('cupper@lab.et', PASSWORD));
    expect((await t.call('GET', '/v1/protocols', undefined, cookie)).status).toBe(200);
    expect((await t.call('GET', '/v1/members', undefined, cookie)).status).toBe(403);
    const body = { email: 'friend@lab.et', role: 'admin' };
    expect((await t.call('POST', '/v1/invites', body, cookie)).status).toBe(403);
  });

  it('cannot be changed by the person who has it', async () => {
    const cookie = t.cookieOf(await t.signIn('cupper@lab.et', PASSWORD));
    await t.call('POST', '/api/auth/update-user', { role: 'admin' }, cookie);
    const me = await (await t.call('GET', '/v1/me', undefined, cookie)).json();
    expect(me).toMatchObject({ role: 'cupper' });
  });

  it('lists members one page at a time', async () => {
    const page = async (query: string) =>
      MemberPageSchema.parse(
        await (await t.call('GET', `/v1/members?${query}`, undefined, t.ownerCookie)).json(),
      );
    const all = await page('limit=100');
    const first = await page('limit=1');
    const second = await page(`limit=1&cursor=${encodeURIComponent(first.nextCursor ?? '')}`);
    expect([...first.items, ...second.items]).toEqual(all.items.slice(0, 2));
    const tooMany = await t.call('GET', '/v1/members?limit=101', undefined, t.ownerCookie);
    expect(tooMany.status).toBe(400);
  });
});

describe('Google login', () => {
  beforeAll(async () => {
    await accept((await invited('judge@lab.et', 'judge')).token);
  });

  const whoIs = async (cookie: string) => (await t.call('GET', '/v1/me', undefined, cookie)).json();

  it('asks Google to send people back to this site', async () => {
    const { url } = await t.google(OWNER.email);
    expect(url.host).toBe('accounts.google.com');
    expect(url.searchParams.get('redirect_uri')).toBe(
      'http://localhost:3000/api/auth/callback/google',
    );
  });

  it('refuses a person without an invite', async () => {
    const { to, cookie } = await t.google('stranger@gmail.com');
    expect(to).toContain('/sign-in?error=not_invited');
    expect(await whoIs(cookie)).toMatchObject({ statusCode: 401 });
    expect(await t.db.select().from(user).where(eq(user.email, 'stranger@gmail.com'))).toEqual([]);
  });

  it('refuses an email that Google has not checked', async () => {
    await invited('unchecked@gmail.com');
    for (const email of ['unchecked@gmail.com', 'judge@lab.et']) {
      const { to, cookie } = await t.google(email, false);
      expect(to).toContain('/sign-in?error=');
      expect(await whoIs(cookie)).toMatchObject({ statusCode: 401 });
    }
  });

  it('opens the same account that has a password', async () => {
    const { to, cookie } = await t.google(OWNER.email);
    expect(to).toBe('/');
    expect(await whoIs(cookie)).toMatchObject({ name: OWNER.name, role: 'admin' });
  });

  it('works for the phone app, which brings its own proof from Google', async () => {
    const native = async (email: string, verified = true) => {
      const token = JSON.stringify({ email, verified });
      const body = { provider: 'google', idToken: { token } };
      return t.call('POST', '/api/auth/sign-in/social', body);
    };
    await invited('phone@gmail.com');
    expect(await whoIs(t.cookieOf(await native('phone@gmail.com')))).toMatchObject({
      email: 'phone@gmail.com',
      role: 'cupper',
    });
    for (const answer of [await native('nobody@gmail.com'), await native('judge@lab.et', false)]) {
      expect(answer.ok).toBe(false);
      expect(t.cookieOf(answer)).toBe('');
    }
    const options = await t.call('GET', '/v1/login-options');
    expect(await options.json()).toEqual({ google: true, googleClientId: 'test-id' });
  });

  it('lets an invited person in with the invited role and uses up the invite', async () => {
    const { token } = await invited('selam@gmail.com', 'judge');
    const { to, cookie } = await t.google('Selam@gmail.com');
    expect(to).toBe('/');
    expect(await whoIs(cookie)).toMatchObject({ email: 'selam@gmail.com', role: 'judge' });
    expect((await accept(token)).status).toBe(410);
  });
});

describe('password guessing', () => {
  const tryMany = async (email: string, times: number, from: (i: number) => string) => {
    let status = 0;
    for (let i = 0; i < times; i++) {
      status = (await t.signIn(email, 'x'.repeat(12), from(i))).status;
    }
    return status;
  };

  it('is slowed down for one address without locking out other people', async () => {
    const status = await tryMany('guess@lab.et', 12, () => '198.51.100.7');
    expect(status).toBe(429);
    expect((await t.signIn(OWNER.email, OWNER.password, '198.51.100.8')).status).toBe(200);
  });

  it('is slowed down for one account even when the address keeps changing', async () => {
    expect(await tryMany('judge@lab.et', 20, (i) => `203.0.113.${i}`)).toBe(401);
    expect(await tryMany('JUDGE@lab.et', 1, () => '203.0.113.99')).toBe(429);
  });
});
