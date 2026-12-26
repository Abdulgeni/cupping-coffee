import {
  type SessionDetail,
  SessionDetailSchema,
  type SessionResults,
  SessionResultsSchema,
} from '@addis/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sheetOf, testApp } from './helpers.js';

type Person = Awaited<ReturnType<Awaited<ReturnType<typeof testApp>>['join']>>;

let t: Awaited<ReturnType<typeof testApp>>;
let judge: Person;
let hanna: Person;
let dawit: Person;
beforeAll(async () => {
  t = await testApp();
  judge = await t.join('judge@lab.et', 'judge', 'Judge');
  hanna = await t.join('hanna@lab.et', 'cupper', 'Hanna');
  dawit = await t.join('dawit@lab.et', 'cupper', 'Dawit');
});
afterAll(() => t?.close());

const send = async (method: string, path: string, who: Person, body?: unknown) =>
  (await t.call(method, `/v1/sessions${path}`, body, who.cookie)).status;
const detail = async (id: string, who: Person): Promise<SessionDetail> =>
  SessionDetailSchema.parse(
    await (await t.call('GET', `/v1/sessions/${id}`, undefined, who.cookie)).json(),
  );
const results = async (id: string, who = hanna): Promise<SessionResults> =>
  SessionResultsSchema.parse(
    await (await t.call('GET', `/v1/sessions/${id}/results`, undefined, who.cookie)).json(),
  );

/** A table with one coffee that both cuppers gave the same rating and locked. */
async function lockedTable(rating = 5) {
  const table = {
    name: 'Table',
    protocolId: 'cva-affective',
    coffees: [{ name: 'Kochere', origin: 'Yirgacheffe', process: 'washed' }],
    cupperIds: [hanna.id, dawit.id],
  };
  const made = await t.call('POST', '/v1/sessions', table, judge.cookie);
  const { id } = (await made.json()) as { id: string };
  const sheet = `/${id}/sheets/${(await detail(id, judge)).coffees[0]?.id}`;
  for (const who of [hanna, dawit]) {
    await send('PUT', sheet, who, { sheet: sheetOf(rating), notes: [], revision: 0 });
    expect(await send('POST', `${sheet}/lock`, who, { revision: 1 })).toBe(200);
  }
  const ask = (who = hanna, reason = 'A wrong tap') =>
    send('POST', `${sheet}/correction`, who, { reason });
  const asks = async () =>
    (await detail(id, judge)).cuppers.flatMap((cupper) => cupper.asks.map((a) => a.id));
  const open = async (who = judge) =>
    send('POST', `/${id}/corrections/${(await asks())[0]}/open`, who);
  const change = async (to: number, revision: number) => {
    const body = { sheet: sheetOf(to), notes: ['jasmine'], revision };
    expect(await send('PUT', sheet, hanna, body)).toBe(200);
    expect(await send('POST', `${sheet}/lock`, hanna, { revision: revision + 1 })).toBe(200);
  };
  const reveal = () => send('POST', `/${id}/reveal`, judge);
  return { id, sheet, ask, asks, open, change, reveal };
}

describe('correcting a locked sheet', () => {
  it('goes from asking to a new lock, and everybody can read it later', async () => {
    const { id, ask, open, change, reveal } = await lockedTable();
    expect(await ask()).toBe(204);
    const [mine] = (await detail(id, hanna)).mySheets ?? [];
    expect(mine).toMatchObject({ correction: 'asked', total: 79, revision: 1 });

    expect(await open()).toBe(204);
    const [again] = (await detail(id, hanna)).mySheets ?? [];
    expect(again).toMatchObject({ correction: 'opened', total: null, revision: 2 });
    await change(7, 2);
    expect((await detail(id, hanna)).mySheets?.[0]?.correction).toBeNull();

    await reveal();
    const { coffees, corrections } = await results(id, dawit);
    expect(coffees[0]?.average).toBe((89.5 + 79) / 2);
    expect(corrections).toMatchObject([
      { cupperId: hanna.id, reason: 'A wrong tap', before: 79, after: 89.5, openedBy: 'Judge' },
    ]);
  });

  it('keeps every step when a sheet is corrected twice', async () => {
    const { id, ask, open, change, reveal } = await lockedTable();
    await ask();
    await open();
    await change(6, 2);
    await ask(hanna, 'Still wrong');
    await open();
    await change(7, 4);
    await reveal();
    const steps = (await results(id)).corrections.map(({ before, after }) => [before, after]);
    expect(steps).toEqual([
      [79, 84.25],
      [84.25, 89.5],
    ]);
  });

  it('leaves out a sheet that was not locked again, and says so', async () => {
    const { id, ask, open, reveal } = await lockedTable();
    await ask();
    await open();
    await reveal();
    const { coffees, corrections } = await results(id);
    expect(coffees[0]?.scores.map((score) => score.cupperId)).toEqual([dawit.id]);
    expect(corrections).toMatchObject([{ before: 79, after: null }]);
  });
});

describe('nobody can go around the rules', () => {
  it('only the host sees a request and can open it, once', async () => {
    const { id, ask, asks, open } = await lockedTable();
    await ask();
    expect(await ask(hanna, 'A better reason')).toBe(204);
    expect(await asks()).toHaveLength(1);
    const seen = await detail(id, dawit);
    expect(seen.cuppers.flatMap((cupper) => cupper.asks)).toEqual([]);
    expect(seen.mySheets?.[0]?.correction).toBeNull();

    const path = `/${id}/corrections/${(await asks())[0]}/open`;
    expect(await open(hanna)).toBe(404);
    expect(await Promise.all([send('POST', path, judge), send('POST', path, judge)])).toEqual([
      204, 204,
    ]);
    expect((await detail(id, hanna)).mySheets?.[0]?.revision).toBe(2);
  });

  it('a host cannot open a sheet that nobody asked for, or that belongs elsewhere', async () => {
    const one = await lockedTable();
    const two = await lockedTable();
    await one.ask();
    const [asked] = await one.asks();
    expect(await send('POST', `/${two.id}/corrections/${asked}/open`, judge)).toBe(404);
    expect(await send('POST', `/${one.id}/corrections/nothing/open`, judge)).toBe(404);
    expect(await send('DELETE', `${one.sheet}/correction`, hanna)).toBe(204);
    expect(await send('POST', `/${one.id}/corrections/${asked}/open`, judge)).toBe(404);
  });

  it('nothing opens after the reveal', async () => {
    const { ask, asks, id, reveal } = await lockedTable();
    await ask();
    const [asked] = await asks();
    await reveal();
    expect(await send('POST', `/${id}/corrections/${asked}/open`, judge)).toBe(423);
    expect(await ask()).toBe(423);
    expect((await results(id)).corrections).toEqual([]);
  });

  it('needs a reason, and a sheet that is locked', async () => {
    const { ask, open } = await lockedTable();
    expect(await ask(hanna, ' ')).toBe(400);
    expect(await ask(judge)).toBe(404);
    await ask();
    await open();
    expect(await ask()).toBe(409);
  });

  it('a session with a correction cannot be deleted, even when no sheet is locked', async () => {
    const { id, ask, asks } = await lockedTable();
    for (const who of [hanna, dawit]) await ask(who);
    for (const asked of await asks()) await send('POST', `/${id}/corrections/${asked}/open`, judge);
    expect((await detail(id, judge)).cuppers.map((cupper) => cupper.locked)).toEqual([0, 0]);
    expect(await send('DELETE', `/${id}`, judge)).toBe(409);
  });
});
