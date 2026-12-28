import {
  AgreementSchema,
  GuestLinkSchema,
  LotDetailSchema,
  type LotFields,
  MemberPageSchema,
  MemberSchema,
  SessionDetailSchema,
  SessionResultsSchema,
} from '@addis/contracts';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sheetOf, testApp } from './helpers.js';

type Person = Awaited<ReturnType<Awaited<ReturnType<typeof testApp>>['join']>>;

let t: Awaited<ReturnType<typeof testApp>>;
let host: Person;
let hanna: Person;
let owner: { cookie: string };
let lots: string[];

const LOT: LotFields = {
  name: '',
  region: 'Guji',
  place: '',
  station: '',
  process: 'natural',
  variety: '',
  altitudeFrom: null,
  altitudeTo: null,
  harvest: 2026,
  grade: '1',
  bags: 10,
  bagKg: 60,
  moisture: null,
  reference: '',
  remarks: '',
};
const NAMES = ['Uraga', 'Kochere', 'Bensa'];

beforeAll(async () => {
  t = await testApp();
  owner = { cookie: t.ownerCookie };
  host = await t.join('host@lab.et', 'judge', 'Host');
  hanna = await t.join('hanna@lab.et', 'cupper', 'Hanna');
  lots = [];
  for (const name of NAMES) {
    const id = crypto.randomUUID();
    await t.call('POST', '/v1/lots', { id, lot: { ...LOT, name } }, host.cookie);
    lots.push(id);
  }
});
afterAll(() => t?.close());

const set = async (more: object, cupperIds = [hanna.id]) => {
  const body = {
    name: 'Table',
    protocolId: 'cva-affective',
    coffees: lots.map((lotId) => ({ lotId })),
    cupperIds,
    ...more,
  };
  const answer = await t.call('POST', '/v1/sessions', body, host.cookie);
  return { status: answer.status, id: ((await answer.json()) as { id: string }).id };
};
const raw = async (path: string, who: { cookie: string }) => {
  const answer = await t.call('GET', path, undefined, who.cookie);
  expect(answer.status, path).toBe(200);
  return answer.text();
};
const see = async (id: string, who: { cookie: string }) =>
  SessionDetailSchema.parse(JSON.parse(await raw(`/v1/sessions/${id}`, who)));
const score = async (id: string, who: Person, rating: number) => {
  for (const coffee of (await see(id, who)).coffees) {
    const path = `/v1/sessions/${id}/sheets/${coffee.id}`;
    await t.call('PUT', path, { sheet: sheetOf(rating), notes: [], revision: 0 }, who.cookie);
    const locked = await t.call('POST', `${path}/lock`, { revision: 1 }, who.cookie);
    expect(locked.status).toBe(200);
  }
};
const results = async (id: string, who: { cookie: string }) =>
  SessionResultsSchema.parse(JSON.parse(await raw(`/v1/sessions/${id}/results`, who)));

const guestOf = async (id: string, name: string) => {
  const answer = await t.call('POST', `/v1/sessions/${id}/guests`, { name }, host.cookie);
  expect(answer.status).toBe(201);
  return GuestLinkSchema.parse(await answer.json());
};
/** Opens the link like the guest page does, and keeps the cookie it gets. */
const enter = async (token: string) => {
  const answer = await t.call('POST', '/v1/guest', { token });
  return { status: answer.status, cookie: t.cookieOf(answer), body: await answer.text() };
};
const as = (cookie: string) => ({ id: '', name: '', cookie }) as Person;

describe('a guest', () => {
  it('scores one table through a link, and reaches nothing else', async () => {
    const { id } = await set({});
    const other = await set({});
    const guest = await guestOf(id, 'Liya from the buyer');
    expect(guest.link).toBe(`http://localhost:3000/guest#${guest.token}`);
    const entered = await enter(guest.token);
    expect(entered.status).toBe(200);
    expect(JSON.parse(entered.body)).toEqual({ sessionId: id });
    expect(entered.cookie).toMatch(/^addis-guest=/);
    const me = MemberSchema.parse(JSON.parse(await raw('/v1/me', as(entered.cookie))));
    expect(me).toMatchObject({ name: 'Liya from the buyer', role: 'cupper', isGuest: true });
    expect(JSON.parse(await raw('/v1/guest', as(entered.cookie)))).toEqual({ sessionId: id });
    expect((await t.call('GET', '/v1/guest', undefined, hanna.cookie)).status).toBe(404);
    const left = await t.call('DELETE', '/v1/guest', undefined, entered.cookie);
    expect(left.headers.get('set-cookie')).toMatch(/^addis-guest=;/);

    const seen = await see(id, as(entered.cookie));
    expect(seen.coffees.every(({ identity }) => identity === null)).toBe(true);
    expect(seen.mySheets).toHaveLength(3);
    const panel = await see(id, host);
    expect(panel.cuppers.map(({ name, isGuest }) => `${name} ${isGuest}`)).toEqual([
      'Hanna false',
      'Liya from the buyer true',
    ]);

    for (const path of [
      '/v1/sessions',
      '/v1/home',
      '/v1/lots',
      '/v1/members',
      '/v1/agreement',
      `/v1/sessions/${id}/cards`,
    ]) {
      const answer = await t.call('GET', path, undefined, entered.cookie);
      expect(answer.status, path).toBe(401);
    }
    const elsewhere = await t.call('GET', `/v1/sessions/${other.id}`, undefined, entered.cookie);
    expect(elsewhere.status).toBe(404);
    const reveal = await t.call('POST', `/v1/sessions/${id}/reveal`, undefined, entered.cookie);
    expect(reveal.status).toBe(401);

    await score(id, as(entered.cookie), 8);
    await score(id, hanna, 6);
    expect((await t.call('POST', `/v1/sessions/${id}/reveal`, undefined, host.cookie)).status).toBe(
      204,
    );
    const shown = await results(id, as(entered.cookie));
    // The guest counts like any blind cupper: (88 + 76) / 2 on the CVA form.
    expect(shown.coffees[0]?.average).toBe(
      ((await results(id, host)).coffees[0]?.scores ?? [])
        .map((x) => x.total)
        .reduce((a, b) => a + b, 0) / 2,
    );
    expect(shown.cuppers.find((c) => c.isGuest)?.isBlind).toBe(true);
    // A guest comes once, so the agreement of the panel leaves them out.
    const agreement = AgreementSchema.parse(JSON.parse(await raw('/v1/agreement', owner)));
    expect(JSON.stringify(agreement)).toContain('Hanna');
    expect(JSON.stringify(agreement)).not.toContain('Liya');

    // Two weeks after the reveal the link closes.
    await t.db.execute(
      sql`update cupping_session set revealed_at = now() - interval '15 days' where id = ${id}`,
    );
    expect((await t.call('GET', '/v1/me', undefined, entered.cookie)).status).toBe(401);
    expect((await enter(guest.token)).status).toBe(404);
  });

  it('is not part of the team, and a new link closes the old one', async () => {
    const { id } = await set({});
    const guest = await guestOf(id, 'Guest Two');
    const members = MemberPageSchema.parse(JSON.parse(await raw('/v1/members', owner)));
    expect(members.items.map((m) => m.name)).not.toContain('Guest Two');
    const made = await set({}, [guest.id]);
    expect(made.status).toBe(400);
    for (const [method, path] of [
      ['PATCH', `/v1/members/${guest.id}`],
      ['POST', `/v1/members/${guest.id}/password-link`],
    ] as const) {
      const answer = await t.call(method, path, { role: 'admin' }, owner.cookie);
      expect(answer.status, path).toBe(404);
    }
    const signIn = await t.signIn(`guest-${guest.id}@guests.invalid`, 'a long password');
    expect(signIn.ok).toBe(false);

    const renewed = await t.call(
      'POST',
      `/v1/sessions/${id}/guests/${guest.id}/link`,
      undefined,
      host.cookie,
    );
    const second = GuestLinkSchema.parse(await renewed.json());
    expect((await enter(guest.token)).status).toBe(404);
    expect((await enter(second.token)).status).toBe(200);
    // Only the host makes links.
    const stranger = await t.call('POST', `/v1/sessions/${id}/guests`, { name: 'X' }, hanna.cookie);
    expect(stranger.status).toBe(404);
  });

  it('sent twice gives one guest, and goes away with a table made by mistake', async () => {
    const { id } = await set({});
    const guestId = crypto.randomUUID();
    for (let i = 0; i < 2; i++) {
      const answer = await t.call(
        'POST',
        `/v1/sessions/${id}/guests`,
        { id: guestId, name: 'Twice' },
        host.cookie,
      );
      expect(answer.status).toBe(201);
    }
    expect((await see(id, host)).cuppers.filter((c) => c.isGuest)).toHaveLength(1);
    expect((await t.call('DELETE', `/v1/sessions/${id}`, undefined, host.cookie)).status).toBe(204);
    const left = (await t.db.execute(
      sql`select id from "user" where id = ${guestId}`,
    )) as unknown as {
      rows: unknown[];
    };
    expect(left.rows).toHaveLength(0);
  });

  it('can be taken off before scoring, and not after', async () => {
    const { id } = await set({});
    const early = await guestOf(id, 'Early');
    const late = await guestOf(id, 'Late');
    const path = (guestId: string) => `/v1/sessions/${id}/guests/${guestId}`;
    expect((await t.call('DELETE', path(early.id), undefined, host.cookie)).status).toBe(204);
    expect((await enter(early.token)).status).toBe(404);
    const { cookie } = await enter(late.token);
    const coffee = (await see(id, as(cookie))).coffees[0]?.id;
    await t.call(
      'PUT',
      `/v1/sessions/${id}/sheets/${coffee}`,
      { sheet: sheetOf(7), notes: [], revision: 0 },
      cookie,
    );
    expect((await t.call('DELETE', path(late.id), undefined, host.cookie)).status).toBe(409);
  });

  it('cannot get in with a wrong link', async () => {
    expect((await enter('x'.repeat(43))).status).toBe(404);
    expect((await enter('short')).status).toBe(400);
    const answer = await t.call('GET', '/v1/me', undefined, 'addis-guest=nothing');
    expect(answer.status).toBe(401);
  });

  it('still gets in with a good link after many wrong ones', async () => {
    const guest = await guestOf((await set({})).id, 'Liya');
    for (let i = 0; i < 101; i++) await enter(`${i}`.padEnd(43, 'x'));
    expect((await enter('y'.repeat(43))).status).toBe(429);
    expect((await enter(guest.token)).status).toBe(200);
  });
});

describe('leaving a cupper out', () => {
  it('takes their scores out of the table, the lot and the export, and back in', async () => {
    const extra = await t.join('dawit@lab.et', 'cupper', 'Dawit');
    const { id } = await set({}, [hanna.id, extra.id]);
    await score(id, hanna, 8);
    await score(id, extra, 4);
    const path = `/v1/sessions/${id}/cuppers/${extra.id}/left-out`;
    expect((await t.call('POST', path, { reason: '' }, host.cookie)).status).toBe(400);
    expect((await t.call('POST', path, { reason: 'Training' }, hanna.cookie)).status).toBe(404);
    expect((await t.call('POST', path, { reason: 'In training' }, host.cookie)).status).toBe(204);
    const seen = await see(id, hanna);
    expect(seen.cuppers.find((c) => c.id === extra.id)?.leftOut).toMatchObject({
      reason: 'In training',
      by: 'Host',
    });
    await t.call('POST', `/v1/sessions/${id}/reveal`, undefined, host.cookie);
    const own = await results(id, host);
    const hannas = own.coffees[0]?.scores.find((s) => s.cupperId === hanna.id)?.total;
    expect(own.coffees[0]?.average).toBe(hannas);
    expect(own.cuppers.find((c) => c.id === extra.id)?.isBlind).toBe(false);
    const lot = LotDetailSchema.parse(JSON.parse(await raw(`/v1/lots/${lots[0]}`, host)));
    expect(JSON.stringify(lot)).toContain(String(hannas));
    const sheet = await raw(`/v1/sheets/sessions/${id}`, host);
    expect(sheet.split('\n').filter((row) => row.includes('Dawit'))[0]).toContain(',no,');

    // Undone after the reveal: the average moves back.
    expect((await t.call('DELETE', path, undefined, host.cookie)).status).toBe(204);
    const again = await results(id, host);
    expect(again.coffees[0]?.average).not.toBe(hannas);
    expect(again.cuppers.every((c) => c.leftOut === null)).toBe(true);
  });
});
