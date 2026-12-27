import {
  type Description,
  EMPTY_DESCRIPTION,
  SessionDetailSchema,
  SessionResultsSchema,
} from '@addis/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { correction } from '../src/db/schema.js';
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

const STRONG: Description = {
  strengths: {
    fragrance: 8,
    aroma: 9,
    flavor: 10,
    aftertaste: 7,
    acidity: 12,
    sweetness: 6,
    mouthfeel: 5,
  },
  tastes: ['sweet'],
  feels: ['smooth'],
};

const newTable = (change: object = {}) => ({
  name: 'Table',
  protocolId: 'cva-affective',
  coffees: [{ name: 'Kochere', origin: '', process: 'washed' }],
  cupperIds: [hanna.id, dawit.id, judge.id],
  describes: true,
  ...change,
});

async function table(change: object = {}) {
  const made = await t.call('POST', '/v1/sessions', newTable(change), judge.cookie);
  const path = `/v1/sessions/${((await made.json()) as { id: string }).id}`;
  const open = async (who = hanna) =>
    SessionDetailSchema.parse(await (await t.call('GET', path, undefined, who.cookie)).json());
  const coffeeId = (await open()).coffees[0]?.id;
  const sheet = `${path}/sheets/${coffeeId}`;
  const save = (body: object, who = hanna) =>
    t.call('PUT', sheet, { sheet: sheetOf(7), notes: [], revision: 0, ...body }, who.cookie);
  const lock = (who = hanna, revision = 1) =>
    t.call('POST', `${sheet}/lock`, { revision }, who.cookie);
  const results = async () => {
    await t.call('POST', `${path}/reveal`, undefined, judge.cookie);
    const answer = await t.call('GET', `${path}/results`, undefined, judge.cookie);
    return SessionResultsSchema.parse(await answer.json()).coffees[0];
  };
  const mine = async () => (await open()).mySheets?.[0];
  return { path, sheet, open, save, lock, results, mine };
}

describe('describing a coffee', () => {
  it('is averaged over the blind cuppers, and never changes a score', async () => {
    const { save, lock, results } = await table();
    await save({ description: STRONG });
    await save(
      { description: { ...STRONG, strengths: { ...STRONG.strengths, acidity: 14 } } },
      dawit,
    );
    // The host knew the names.
    await save({ description: { ...STRONG, strengths: { acidity: 0 }, tastes: ['salty'] } }, judge);
    const totals = [];
    for (const who of [hanna, dawit, judge]) {
      totals.push(((await (await lock(who)).json()) as { total: number }).total);
    }
    expect(new Set(totals).size).toBe(1);
    const coffee = await results();
    expect(coffee?.described).toMatchObject({
      cuppers: 2,
      strengths: { acidity: 13, fragrance: 8 },
      tastes: [{ id: 'sweet', count: 2 }],
    });
    expect(coffee?.scores.map((score) => score.strengths.acidity).toSorted()).toEqual([0, 12, 14]);
  });

  it('stays when an older phone saves the same sheet without it', async () => {
    const { save, lock, mine, results } = await table();
    await save({ description: STRONG });
    expect((await save({ sheet: sheetOf(8), revision: 1 })).status).toBe(200);
    // The same save again after a lost answer.
    expect((await save({ sheet: sheetOf(8), revision: 1 })).status).toBe(200);
    expect(await mine()).toMatchObject({ revision: 2, description: STRONG });
    expect((await lock(hanna, 2)).status).toBe(200);
    expect((await results())?.described?.cuppers).toBe(1);
  });

  it('knows a repeated save from another one', async () => {
    const { save, mine } = await table();
    expect((await save({ description: STRONG })).status).toBe(200);
    expect((await save({ description: STRONG })).status).toBe(200);
    expect((await save({ description: EMPTY_DESCRIPTION })).status).toBe(409);
    expect((await mine())?.revision).toBe(1);
  });

  it('is off unless the host asks for it, as an older phone does', async () => {
    const { save, lock, open, results } = await table({ describes: undefined });
    expect((await open()).describes).toBe(false);
    expect((await save({ description: STRONG })).status).toBe(422);
    expect((await save({})).status).toBe(200);
    await lock();
    expect((await results())?.described).toBeNull();
  });

  it('refuses numbers and forms that do not fit', async () => {
    const { save } = await table();
    const tooStrong = { ...STRONG, strengths: { flavor: 16 } };
    expect((await save({ description: tooStrong })).status).toBe(400);
    const body = newTable({ protocolId: 'sca-2004' });
    expect((await t.call('POST', '/v1/sessions', body, judge.cookie)).status).toBe(400);
  });

  it('keeps the old description when a locked sheet is corrected', async () => {
    const { sheet, path, save, lock, open, mine, results } = await table();
    await save({ description: STRONG });
    await lock();
    const reason = { reason: 'I mixed up two cups' };
    await t.call('POST', `${sheet}/correction`, reason, hanna.cookie);
    const ask = (await open(judge)).cuppers.flatMap((cupper) => cupper.asks)[0];
    await t.call('POST', `${path}/corrections/${ask?.id}/open`, undefined, judge.cookie);
    const now = { ...STRONG, tastes: ['bitter'] };
    const revision = (await mine())?.revision ?? 0;
    expect((await save({ description: now, revision })).status).toBe(200);
    expect((await lock(hanna, revision + 1)).status).toBe(200);
    expect((await results())?.described?.tastes).toEqual([{ id: 'bitter', count: 1 }]);
    const kept = await t.db.select().from(correction);
    expect(kept.map((one) => one.description)).toEqual([STRONG]);
  });
});
