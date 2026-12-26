import { PouredSchema, SessionDetailSchema, STANDARD_RECIPE } from '@addis/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sheetOf, testApp } from './helpers.js';

type Person = Awaited<ReturnType<Awaited<ReturnType<typeof testApp>>['join']>>;

let t: Awaited<ReturnType<typeof testApp>>;
let judge: Person;
let hanna: Person;
let stranger: Person;
beforeAll(async () => {
  t = await testApp();
  judge = await t.join('judge@lab.et', 'judge', 'Judge');
  hanna = await t.join('hanna@lab.et', 'cupper', 'Hanna');
  stranger = await t.join('dawit@lab.et', 'cupper', 'Dawit');
});
afterAll(() => t?.close());

async function table(extra: object = {}) {
  const body = {
    name: 'Table',
    protocolId: 'cva-affective',
    coffees: ['Kochere', 'Uraga'].map((name) => ({ name, origin: '', process: 'washed' })),
    cupperIds: [hanna.id],
    ...extra,
  };
  const made = await t.call('POST', '/v1/sessions', body, judge.cookie);
  const { id } = (await made.json()) as { id: string };
  const detail = async (who = hanna) =>
    SessionDetailSchema.parse(
      await (await t.call('GET', `/v1/sessions/${id}`, undefined, who.cookie)).json(),
    );
  const [first, second] = (await detail()).coffees.map((coffee) => coffee.id);
  const path = (coffeeId = first) => `/v1/sessions/${id}/coffees/${coffeeId}/pour`;
  const pour = (who = hanna, ago = 0, coffeeId = first) =>
    t.call('POST', path(coffeeId), { ago }, who.cookie);
  const undo = async (who = hanna) =>
    (await t.call('DELETE', path(), undefined, who.cookie)).status;
  return { id, first, second, detail, pour, undo };
}

describe('the recipe of a session', () => {
  it('is the standard one when nobody sends one', async () => {
    expect((await (await table()).detail()).recipe).toEqual(STANDARD_RECIPE);
  });

  it('is kept as the lab wrote it', async () => {
    const recipe = { milliliters: 240, grams: 13.2, celsius: 94, breakAfter: 3 };
    expect((await (await table({ recipe })).detail()).recipe).toEqual(recipe);
  });
});

describe('the clock of a coffee', () => {
  it('starts for everyone at the table, and only for that coffee', async () => {
    const { first, detail, pour } = await table();
    const before = Date.now();
    const answer = await pour();
    expect(answer.status).toBe(200);
    const { pouredAt } = PouredSchema.parse(await answer.json());
    expect(Date.parse(pouredAt)).toBeGreaterThanOrEqual(before);
    for (const who of [hanna, judge]) {
      const times = (await detail(who)).coffees.map((c) => [c.id === first, c.pouredAt]);
      expect(times).toEqual([
        [true, pouredAt],
        [false, null],
      ]);
    }
  });

  it('counts back to the tap when the internet was away', async () => {
    const { pour } = await table();
    const { pouredAt } = PouredSchema.parse(await (await pour(hanna, 90_000)).json());
    expect(Math.abs(Date.now() - 90_000 - Date.parse(pouredAt))).toBeLessThan(5000);
  });

  it('keeps the first tap', async () => {
    const { pour } = await table();
    const first = await (await pour(hanna, 60_000)).json();
    expect(await (await pour(judge)).json()).toEqual(first);
  });

  it('can be taken back after a wrong tap', async () => {
    const { detail, pour, undo } = await table();
    await pour();
    expect(await undo(judge)).toBe(204);
    expect((await detail()).coffees[0]?.pouredAt).toBeNull();
    expect((await pour()).status).toBe(200);
  });

  it('is closed for people who are not at the table', async () => {
    const { pour, undo } = await table();
    const other = await table();
    expect((await pour(stranger)).status).toBe(404);
    expect(await undo(stranger)).toBe(404);
    expect((await pour(hanna, 0, other.first)).status).toBe(404);
  });

  it('refuses a time that cannot be true', async () => {
    const { pour } = await table();
    expect((await pour(hanna, -5000)).status).toBe(400);
    expect((await pour(hanna, 7 * 60 * 60_000)).status).toBe(400);
  });

  it('stops at the reveal', async () => {
    const { id, first, pour, undo } = await table();
    const sheet = `/v1/sessions/${id}/sheets/${first}`;
    const content = { sheet: sheetOf(7), notes: [], revision: 0 };
    await t.call('PUT', sheet, content, hanna.cookie);
    await t.call('POST', `${sheet}/lock`, { revision: 1 }, hanna.cookie);
    await t.call('POST', `/v1/sessions/${id}/reveal`, undefined, judge.cookie);
    expect((await pour()).status).toBe(423);
    expect(await undo()).toBe(423);
  });
});
