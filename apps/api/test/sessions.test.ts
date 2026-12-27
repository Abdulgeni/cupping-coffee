import {
  type NewSession,
  type SessionDetail,
  SessionDetailSchema,
  SessionPageSchema,
  type SessionResults,
  SessionResultsSchema,
} from '@addis/contracts';
import type { Sheet } from '@addis/protocols';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sheetOf, testApp } from './helpers.js';

type Person = Awaited<ReturnType<Awaited<ReturnType<typeof testApp>>['join']>>;

let t: Awaited<ReturnType<typeof testApp>>;
let judge: Person;
let hanna: Person;
let dawit: Person;
let stranger: Person;
beforeAll(async () => {
  t = await testApp();
  judge = await t.join('judge@lab.et', 'judge', 'Judge');
  hanna = await t.join('hanna@lab.et', 'cupper', 'Hanna');
  dawit = await t.join('dawit@lab.et', 'cupper', 'Dawit');
  stranger = await t.join('other@lab.et', 'judge', 'Other');
});
afterAll(() => t?.close());

const COFFEES: NewSession['coffees'] = [
  { name: 'Kochere', origin: 'Yirgacheffe', process: 'washed' },
  { name: 'Uraga', origin: 'Guji', process: 'natural' },
];

const start = async (cuppers = [hanna, dawit], coffees = COFFEES) => {
  const body = {
    name: 'Morning table',
    protocolId: 'cva-affective',
    coffees,
    cupperIds: cuppers.map((c) => c.id),
  };
  const response = await t.call('POST', '/v1/sessions', body, judge.cookie);
  expect(response.status).toBe(201);
  return ((await response.json()) as { id: string }).id;
};
const open = async (id: string, who: Person): Promise<SessionDetail> =>
  SessionDetailSchema.parse(
    await (await t.call('GET', `/v1/sessions/${id}`, undefined, who.cookie)).json(),
  );
/** Finds the coffee by its name, which only the host can do before the reveal. */
const coffeeId = async (id: string, name: string) =>
  (await open(id, judge)).coffees.find((c) => c.identity?.name === name)?.id ?? '';
const save = (
  id: string,
  coffee: string,
  who: Person,
  sheet: Sheet,
  revision = 0,
  notes = ['jasmine'],
) => t.call('PUT', `/v1/sessions/${id}/sheets/${coffee}`, { sheet, notes, revision }, who.cookie);
const lock = (id: string, coffee: string, who: Person, revision = 1) =>
  t.call('POST', `/v1/sessions/${id}/sheets/${coffee}/lock`, { revision }, who.cookie);
const reveal = (id: string, who = judge) =>
  t.call('POST', `/v1/sessions/${id}/reveal`, undefined, who.cookie);
const score = async (id: string, coffee: string, who: Person, rating: number) => {
  expect((await save(id, coffee, who, sheetOf(rating))).status).toBe(200);
  expect((await lock(id, coffee, who)).status).toBe(200);
};

describe('blind cupping', () => {
  it('gives every coffee its own three-digit code', async () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ ...COFFEES[0], name: `Lot ${i}` }));
    const { coffees } = await open(await start([hanna], many as NewSession['coffees']), judge);
    const codes = coffees.map((c) => c.code);
    const inCommon = (a: string, b: string) => [...a].filter((d, i) => d === b[i]).length;
    for (const a of codes) {
      expect(codes.filter((b) => inCommon(a, b) > 1)).toEqual([a]);
    }
    for (const { code } of coffees) expect(code).toMatch(/^[1-9]\d\d$/);
    // The table order is random, so it cannot give the names away.
    expect(coffees.map((c) => c.identity?.name)).not.toEqual(many.map((c) => c.name));
  });

  it('never sends a name to anyone but the host before the reveal', async () => {
    const id = await start();
    const admin = { id: '', name: '', cookie: t.ownerCookie };
    for (const who of [hanna, dawit, admin]) {
      const paths = [
        ['', 200],
        [`/${id}`, 200],
        [`/${id}/results`, 409],
      ] as const;
      for (const [path, status] of paths) {
        const answer = await t.call('GET', `/v1/sessions${path}`, undefined, who.cookie);
        expect(answer.status).toBe(status);
        expect(await answer.text()).not.toMatch(/Kochere|Uraga|Yirgacheffe|Guji/);
      }
    }
    expect((await open(id, judge)).coffees[0]?.identity).not.toBeNull();
  });

  it('shows cuppers how far the others are, but not their scores', async () => {
    const id = await start();
    await score(id, await coffeeId(id, 'Uraga'), dawit, 9);
    const seen = await open(id, hanna);
    expect(seen.cuppers.map((c) => [c.name, c.locked])).toEqual([
      ['Dawit', 1],
      ['Hanna', 0],
    ]);
    expect(seen.mySheets?.every((s) => s.sheet === null && s.total === null)).toBe(true);
    const text = await (await t.call('GET', `/v1/sessions/${id}`, undefined, hanna.cookie)).text();
    expect(text).not.toContain('"total":100');
  });

  it('hides the session from people who are not in it', async () => {
    const id = await start();
    const coffee = await coffeeId(id, 'Uraga');
    const path = `/v1/sessions/${id}`;
    expect((await t.call('GET', path, undefined, stranger.cookie)).status).toBe(404);
    expect((await save(id, coffee, stranger, sheetOf(5))).status).toBe(404);
    expect((await save(id, coffee, judge, sheetOf(5))).status).toBe(404);
    expect((await reveal(id, stranger)).status).toBe(404);
    expect((await reveal(id, hanna)).status).toBe(404);
  });
});

describe('starting a session', () => {
  it("makes one session when the same request comes twice, and never gives away a stranger's", async () => {
    const id = crypto.randomUUID();
    const body = {
      id,
      name: 'Twice',
      protocolId: 'cva-affective',
      coffees: COFFEES,
      cupperIds: [hanna.id],
    };
    const send = (cookie: string) => t.call('POST', '/v1/sessions', body, cookie);
    const answers = await Promise.all([send(judge.cookie), send(judge.cookie)]);
    for (const answer of [...answers, await send(judge.cookie)]) {
      expect(answer.status).toBe(201);
      expect(await answer.json()).toEqual({ id });
    }
    expect((await open(id, judge)).coffees).toHaveLength(COFFEES.length);
    expect((await send(t.ownerCookie)).status).toBe(409);
  });

  it('is only for judges and admins', async () => {
    const body = {
      name: 'x',
      protocolId: 'cva-affective',
      coffees: COFFEES,
      cupperIds: [hanna.id],
    };
    expect((await t.call('POST', '/v1/sessions', body, hanna.cookie)).status).toBe(403);
    expect((await t.call('POST', '/v1/sessions', body, t.ownerCookie)).status).toBe(201);
  });

  it.each([
    ['no coffees', { coffees: [] }],
    ['13 coffees', { coffees: Array.from({ length: 13 }, () => COFFEES[0]) }],
    ['a cupper who does not exist', { cupperIds: ['nobody'] }],
    ['a form that does not exist', { protocolId: 'nothing' }],
    ['a coffee without a name', { coffees: [{ name: ' ', origin: '', process: 'washed' }] }],
  ])('refuses %s', async (_name, change) => {
    const body = {
      name: 'x',
      protocolId: 'cva-affective',
      coffees: COFFEES,
      cupperIds: [hanna.id],
    };
    const answer = await t.call('POST', '/v1/sessions', { ...body, ...change }, judge.cookie);
    expect(answer.status).toBe(400);
  });
});

describe('scoring', () => {
  it('keeps an unfinished sheet and gives it back', async () => {
    const id = await start();
    const coffee = await coffeeId(id, 'Kochere');
    const half = sheetOf(7, 3);
    expect(await (await save(id, coffee, hanna, half)).json()).toEqual({ revision: 1 });
    const mine = (await open(id, hanna)).mySheets?.find((s) => s.coffeeId === coffee);
    expect(mine).toEqual({
      coffeeId: coffee,
      sheet: half,
      notes: ['jasmine'],
      revision: 1,
      total: null,
      description: null,
      correction: null,
    });
    expect((await lock(id, coffee, hanna)).status).toBe(422);
  });

  it('accepts the same save twice but refuses to overwrite another device', async () => {
    const id = await start();
    const coffee = await coffeeId(id, 'Kochere');
    await save(id, coffee, hanna, sheetOf(7));
    expect(await (await save(id, coffee, hanna, sheetOf(7))).json()).toEqual({ revision: 1 });
    expect((await save(id, coffee, hanna, sheetOf(4))).status).toBe(409);
    expect(await (await save(id, coffee, hanna, sheetOf(8), 1)).json()).toEqual({ revision: 2 });
    expect((await lock(id, coffee, hanna, 1)).status).toBe(409);
  });

  it('saves only once when two devices save together', async () => {
    const id = await start();
    const coffee = await coffeeId(id, 'Kochere');
    const answers = await Promise.all([
      save(id, coffee, hanna, sheetOf(3)),
      save(id, coffee, hanna, sheetOf(6)),
    ]);
    expect(answers.map((a) => a.status).toSorted()).toEqual([200, 409]);
  });

  it('makes a locked sheet final', async () => {
    const id = await start();
    const coffee = await coffeeId(id, 'Kochere');
    await save(id, coffee, hanna, sheetOf(5));
    expect(await (await lock(id, coffee, hanna)).json()).toEqual({ total: 79 });
    expect(await (await lock(id, coffee, hanna)).json()).toEqual({ total: 79 });
    expect((await save(id, coffee, hanna, sheetOf(9), 1)).status).toBe(423);
  });

  it.each([
    ['a rating off the scale', { sheet: sheetOf(12) }, 422],
    ['another form', { sheet: { ...sheetOf(5), protocolId: 'sca-2004' } }, 422],
    ['an unknown flavor', { notes: ['petrol'] }, 400],
  ])('refuses %s', async (_name, change, status) => {
    const id = await start();
    const path = `/v1/sessions/${id}/sheets/${await coffeeId(id, 'Kochere')}`;
    const body = { sheet: sheetOf(5), notes: [], revision: 0, ...change };
    expect((await t.call('PUT', path, body, hanna.cookie)).status).toBe(status);
  });
});

describe('the reveal', () => {
  const results = async (id: string, who: Person): Promise<SessionResults> =>
    SessionResultsSchema.parse(
      await (await t.call('GET', `/v1/sessions/${id}/results`, undefined, who.cookie)).json(),
    );

  it('ranks the coffees and shows the names to everyone in the session', async () => {
    const id = await start();
    const [kochere, uraga] = [await coffeeId(id, 'Kochere'), await coffeeId(id, 'Uraga')];
    await score(id, kochere, hanna, 5);
    await score(id, kochere, dawit, 6);
    await score(id, uraga, hanna, 9);
    await score(id, uraga, dawit, 8);
    expect((await reveal(id)).status).toBe(204);
    expect((await reveal(id)).status).toBe(204);

    const { coffees } = await results(id, hanna);
    expect(coffees.map((c) => [c.identity.name, c.average])).toEqual([
      ['Uraga', 97.375],
      ['Kochere', 81.625],
    ]);
    expect(coffees[0]?.notes).toEqual([{ id: 'jasmine', count: 2 }]);
    expect((await open(id, dawit)).coffees.every((c) => c.identity !== null)).toBe(true);
  });

  it('waits for the first locked sheet and leaves out the open ones', async () => {
    const id = await start();
    const coffee = await coffeeId(id, 'Uraga');
    await save(id, coffee, dawit, sheetOf(1));
    expect((await reveal(id)).status).toBe(409);
    expect(
      (await t.call('GET', `/v1/sessions/${id}/results`, undefined, judge.cookie)).status,
    ).toBe(409);
    await score(id, coffee, hanna, 5);
    await reveal(id);
    expect((await save(id, coffee, dawit, sheetOf(9), 1)).status).toBe(423);
    expect((await lock(id, coffee, dawit)).status).toBe(423);
    const { coffees } = await results(id, judge);
    expect(coffees.map((c) => [c.identity.name, c.average, c.scores.length])).toEqual([
      ['Uraga', 79, 1],
      ['Kochere', null, 0],
    ]);
  });

  it('does not count a host who also cupped, because they knew the names', async () => {
    const id = await start([judge, hanna]);
    const coffee = await coffeeId(id, 'Uraga');
    await score(id, coffee, judge, 9);
    await score(id, coffee, hanna, 5);
    await reveal(id);
    const { coffees, cuppers } = await results(id, hanna);
    expect(coffees[0]?.average).toBe(79);
    expect(coffees[0]?.scores).toHaveLength(2);
    expect(coffees[0]?.profile).toMatchObject({ flavor: 5, overall: 5 });
    expect(coffees[0]?.cups).toEqual({ clean: 5, total: 5 });
    expect(coffees[0]?.notes).toEqual([{ id: 'jasmine', count: 1 }]);
    expect(cuppers.map((c) => [c.name, c.isBlind])).toEqual([
      ['Hanna', true],
      ['Judge', false],
    ]);
  });
});

describe('the list of sessions', () => {
  it('shows people their own sessions, newest first, one page at a time', async () => {
    const [older, newer] = [await start([stranger]), await start([stranger])];
    const page = async (query: string) =>
      SessionPageSchema.parse(
        await (await t.call('GET', `/v1/sessions?${query}`, undefined, stranger.cookie)).json(),
      );
    const first = await page('limit=1');
    const second = await page(`limit=1&cursor=${encodeURIComponent(first.nextCursor ?? '')}`);
    expect([first.items[0]?.id, second.items[0]?.id]).toEqual([newer, older]);
    expect(second.nextCursor).toBeNull();
    expect(first.items[0]).toMatchObject({ mineLeft: 2, locked: 0, expected: 2, isHost: false });
    const bad = await t.call('GET', '/v1/sessions?cursor=x', undefined, stranger.cookie);
    expect(bad.status).toBe(400);
  });

  it('needs the same number of queries for one session and for many', async () => {
    const count = async (limit: number) => {
      t.queries.length = 0;
      const answer = await t.call('GET', `/v1/sessions?limit=${limit}`, undefined, judge.cookie);
      expect(answer.status).toBe(200);
      return t.queries.length;
    };
    expect(await count(1)).toBe(await count(10));
  });
});

it('can be deleted by the host until a score is locked', async () => {
  const id = await start();
  const path = `/v1/sessions/${id}`;
  await save(id, await coffeeId(id, 'Uraga'), hanna, sheetOf(5));
  expect((await t.call('DELETE', path, undefined, hanna.cookie)).status).toBe(404);
  expect((await t.call('DELETE', path, undefined, judge.cookie)).status).toBe(204);
  expect((await t.call('GET', path, undefined, judge.cookie)).status).toBe(404);

  const scored = await start();
  await score(scored, await coffeeId(scored, 'Uraga'), hanna, 5);
  expect((await t.call('DELETE', `/v1/sessions/${scored}`, undefined, judge.cookie)).status).toBe(
    409,
  );
});
