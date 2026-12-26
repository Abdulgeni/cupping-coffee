import {
  type LotDetail,
  LotDetailSchema,
  type LotFields,
  LotPageSchema,
  SessionDetailSchema,
  SessionResultsSchema,
} from '@addis/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sheetOf, testApp } from './helpers.js';

type Person = Awaited<ReturnType<Awaited<ReturnType<typeof testApp>>['join']>>;

let t: Awaited<ReturnType<typeof testApp>>;
let judge: Person;
let other: Person;
let hanna: Person;
beforeAll(async () => {
  t = await testApp();
  judge = await t.join('judge@lab.et', 'judge', 'Judge');
  other = await t.join('other@lab.et', 'judge', 'Other');
  hanna = await t.join('hanna@lab.et', 'cupper', 'Hanna');
});
afterAll(() => t?.close());

const KOCHERE: LotFields = {
  name: 'Kochere Hafursa',
  region: 'Yirgacheffe',
  place: 'Kochere, Hafursa',
  station: 'Hafursa washing station',
  process: 'washed',
  variety: 'Kurume, Dega',
  altitudeFrom: 1950,
  altitudeTo: 2200,
  harvest: 2026,
  grade: '1',
  bags: 120,
  bagKg: 60,
  moisture: 10.8,
  reference: 'AE-0126',
  remarks: '',
};
const add = async (change: Partial<LotFields> = {}, who = judge) => {
  const id = crypto.randomUUID();
  const body = { id, lot: { ...KOCHERE, ...change } };
  const answer = await t.call('POST', '/v1/lots', body, who.cookie);
  expect(answer.status).toBe(201);
  return id;
};
const list = async (query = '', who = judge) =>
  LotPageSchema.parse(
    await (await t.call('GET', `/v1/lots?${query}`, undefined, who.cookie)).json(),
  );
const open = async (id: string, who = judge): Promise<LotDetail> =>
  LotDetailSchema.parse(
    await (await t.call('GET', `/v1/lots/${id}`, undefined, who.cookie)).json(),
  );

/** Puts one lot on a table. Everybody gives it the same rating and locks it. */
async function cup(lotId: string, ratings: [Person, number][], reveal = true) {
  const table = {
    name: 'Lot table',
    protocolId: 'cva-affective',
    coffees: [{ lotId }],
    cupperIds: ratings.map(([person]) => person.id),
  };
  const made = await t.call('POST', '/v1/sessions', table, judge.cookie);
  expect(made.status).toBe(201);
  const path = `/v1/sessions/${((await made.json()) as { id: string }).id}`;
  const detail = SessionDetailSchema.parse(
    await (await t.call('GET', path, undefined, judge.cookie)).json(),
  );
  const coffee = `${path}/sheets/${detail.coffees[0]?.id}`;
  for (const [person, rating] of ratings) {
    const body = { sheet: sheetOf(rating), notes: ['jasmine'], revision: 0 };
    await t.call('PUT', coffee, body, person.cookie);
    await t.call('POST', `${coffee}/lock`, { revision: 1 }, person.cookie);
  }
  if (reveal) await t.call('POST', `${path}/reveal`, undefined, judge.cookie);
  return { path, identity: detail.coffees[0]?.identity };
}

describe('the list of lots', () => {
  it('is only for judges and admins', async () => {
    const id = await add();
    for (const [method, path, body] of [
      ['GET', '/v1/lots'],
      ['GET', `/v1/lots/${id}`],
      ['POST', '/v1/lots', { id: crypto.randomUUID(), lot: KOCHERE }],
      ['PUT', `/v1/lots/${id}`, KOCHERE],
      ['PATCH', `/v1/lots/${id}`, { isAway: true }],
    ] as const) {
      expect((await t.call(method, path, body, hanna.cookie)).status).toBe(403);
      expect((await t.call(method, path, body)).status).toBe(401);
    }
  });

  it('makes one lot when the same request comes twice', async () => {
    const body = { id: crypto.randomUUID(), lot: KOCHERE };
    const send = (who: Person) => t.call('POST', '/v1/lots', body, who.cookie);
    expect((await Promise.all([send(judge), send(judge)])).map((a) => a.status)).toEqual([
      201, 201,
    ]);
    expect((await send(other)).status).toBe(409);
  });

  it.each([
    ['no name', { name: ' ' }],
    ['altitudes the wrong way round', { altitudeFrom: 2200, altitudeTo: 1950 }],
    ['only the higher altitude', { altitudeFrom: null }],
    ['a grade that does not exist', { grade: '9' }],
    ['half a bag', { bags: 1.5 }],
  ])('refuses %s', async (_name, change) => {
    const body = { id: crypto.randomUUID(), lot: { ...KOCHERE, ...change } };
    expect((await t.call('POST', '/v1/lots', body, judge.cookie)).status).toBe(400);
  });

  it('finds lots by a part of a word, also with special signs', async () => {
    const id = await add({ name: 'Uraga 100%_ripe', region: 'Guji' });
    for (const word of ['uraga', 'GUJ', '100%_r']) {
      const { items } = await list(`find=${encodeURIComponent(word)}`);
      expect(items.map((item) => item.id)).toEqual([id]);
    }
    expect((await list(`find=${encodeURIComponent('%')}`)).items).toHaveLength(1);
  });

  it('goes from new to old, one page at a time', async () => {
    const [older, newer] = [await add({ name: 'Older' }), await add({ name: 'Newer' })];
    const first = await list('limit=1');
    const second = await list(`limit=1&cursor=${encodeURIComponent(first.nextCursor ?? '')}`);
    expect([first.items[0]?.id, second.items[0]?.id]).toEqual([newer, older]);
  });

  it('puts lots away and brings them back', async () => {
    const id = await add();
    const has = async (query: string) => (await list(query)).items.some((item) => item.id === id);
    const move = (isAway: boolean) => t.call('PATCH', `/v1/lots/${id}`, { isAway }, other.cookie);
    expect((await move(true)).status).toBe(204);
    expect([await has('limit=100'), await has('limit=100&away=yes')]).toEqual([false, true]);
    expect((await open(id)).isAway).toBe(true);
    await move(false);
    expect(await has('limit=100')).toBe(true);
  });

  it('needs the same number of queries for one lot and for many', async () => {
    const count = async (limit: number) => {
      t.queries.length = 0;
      await list(`limit=${limit}`);
      return t.queries.length;
    };
    expect(await count(1)).toBe(await count(100));
  });
});

describe('the history of a lot', () => {
  it('grows with every table, and counts only blind scores', async () => {
    const id = await add();
    const { identity } = await cup(id, [[hanna, 5]]);
    expect(identity).toEqual({
      name: 'Kochere Hafursa',
      origin: 'Yirgacheffe',
      process: 'washed',
      lotId: id,
    });
    await cup(id, [
      [hanna, 7],
      [judge, 9],
    ]);
    const { cuppings } = await open(id);
    expect(cuppings.map(({ average, cuppers }) => [average, cuppers])).toEqual([
      [89.5, 1],
      [79, 1],
    ]);
    expect(cuppings[0]?.notes).toEqual([{ id: 'jasmine', count: 1 }]);
    const [item] = (await list()).items.filter((lot) => lot.id === id);
    expect(item).toMatchObject({ cuppings: 2, latest: { average: 89.5 } });
  });

  it('never tells that a lot is on a table that is still blind', async () => {
    const id = await add();
    const before = [await open(id, other), await list('limit=100', other)];
    const { path } = await cup(id, [[other, 7]], false);
    expect([await open(id, other), await list('limit=100', other)]).toEqual(before);
    const seen = await (await t.call('GET', path, undefined, other.cookie)).text();
    expect(seen).not.toContain(id);
    expect(seen).not.toContain('Kochere');
    await t.call('POST', `${path}/reveal`, undefined, judge.cookie);
    expect((await open(id, other)).cuppings).toHaveLength(1);
  });

  it('gives a link only to people who may open the session', async () => {
    const id = await add();
    await cup(id, [[hanna, 7]]);
    expect((await open(id, judge)).cuppings[0]?.sessionId).toBeTruthy();
    expect((await open(id, other)).cuppings[0]?.sessionId).toBeNull();
  });

  it('keeps old results as they were when the lot changes', async () => {
    const id = await add();
    const { path } = await cup(id, [[hanna, 7]]);
    const body = { ...KOCHERE, name: 'A new name', bags: 80 };
    expect((await t.call('PUT', `/v1/lots/${id}`, body, other.cookie)).status).toBe(204);
    expect(await open(id)).toMatchObject({ name: 'A new name', bags: 80 });
    const answer = await t.call('GET', `${path}/results`, undefined, judge.cookie);
    const { coffees } = SessionResultsSchema.parse(await answer.json());
    expect(coffees[0]?.identity).toMatchObject({ name: 'Kochere Hafursa', lotId: id });
  });

  it('refuses a table with a lot that does not exist', async () => {
    const table = {
      name: 'Table',
      protocolId: 'cva-affective',
      coffees: [{ lotId: 'nothing' }],
      cupperIds: [hanna.id],
    };
    expect((await t.call('POST', '/v1/sessions', table, judge.cookie)).status).toBe(400);
    expect((await t.call('GET', '/v1/lots/nothing', undefined, judge.cookie)).status).toBe(404);
    expect((await t.call('PUT', '/v1/lots/nothing', KOCHERE, judge.cookie)).status).toBe(404);
  });
});
