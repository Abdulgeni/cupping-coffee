import {
  ComparisonSchema,
  HomeSchema,
  type LotFields,
  LotPageSchema,
  progressOf,
  SessionDetailSchema,
  SessionPageSchema,
  stepOf,
} from '@addis/contracts';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { csv } from '../src/reports/csv.js';
import { sheetOf, testApp } from './helpers.js';

type Person = Awaited<ReturnType<Awaited<ReturnType<typeof testApp>>['join']>>;

let t: Awaited<ReturnType<typeof testApp>>;
let judge: Person;
let other: Person;
let hanna: Person;
let owner: { cookie: string };
beforeAll(async () => {
  t = await testApp();
  owner = { cookie: t.ownerCookie };
  judge = await t.join('judge@lab.et', 'judge', 'Judge');
  other = await t.join('other@lab.et', 'judge', 'Other');
  hanna = await t.join('hanna@lab.et', 'cupper', 'Hanna');
});
afterAll(() => t?.close());

const LOT: LotFields = {
  name: 'Uraga',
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
const read = async (path: string, who: { cookie: string }) => {
  const answer = await t.call('GET', path, undefined, who.cookie);
  expect(answer.status, path).toBe(200);
  return answer.json();
};
const home = async (who: { cookie: string }) => HomeSchema.parse(await read('/v1/home', who));
const addLot = async (name: string) => {
  const id = crypto.randomUUID();
  await t.call('POST', '/v1/lots', { id, lot: { ...LOT, name } }, judge.cookie);
  return id;
};
const grade = (lotId: string) =>
  t.call(
    'POST',
    `/v1/lots/${lotId}/gradings`,
    {
      id: crypto.randomUUID(),
      ago: 0,
      green: {
        defects: {},
        screens: {},
        moisture: 11,
        waterActivity: null,
        color: null,
        isOdorClean: null,
        remarks: '',
      },
    },
    judge.cookie,
  );
const roast = (lotId: string) =>
  t.call(
    'PUT',
    `/v1/lots/${lotId}/roasts/${crypto.randomUUID()}`,
    {
      ago: 0,
      roast: {
        greenGrams: 100,
        roastedGrams: 86,
        seconds: 560,
        firstCrack: 450,
        color: 63,
        problems: [],
        remarks: '',
      },
    },
    judge.cookie,
  );
async function table(name: string, lotIds: string[], rating: number, reveal = true) {
  const body = {
    name,
    protocolId: 'cva-affective',
    coffees: lotIds.map((lotId) => ({ lotId })),
    cupperIds: [hanna.id],
  };
  const made = await t.call('POST', '/v1/sessions', body, judge.cookie);
  const { id } = (await made.json()) as { id: string };
  const { coffees } = SessionDetailSchema.parse(await read(`/v1/sessions/${id}`, judge));
  for (const coffee of rating ? coffees : []) {
    const path = `/v1/sessions/${id}/sheets/${coffee.id}`;
    const sheet = { sheet: sheetOf(rating), notes: ['jasmine'], revision: 0 };
    await t.call('PUT', path, sheet, hanna.cookie);
    await t.call('POST', `${path}/lock`, { revision: 1 }, hanna.cookie);
  }
  if (reveal) await t.call('POST', `/v1/sessions/${id}/reveal`, undefined, judge.cookie);
  return { id, coffees };
}

describe('the steps of the lots', () => {
  it('says the same in the database and in the shared rule', async () => {
    const [fresh, graded, roasted, cupped, hold, done, blind] = await Promise.all(
      ['Fresh', 'Graded', 'Roasted', 'Cupped', 'Hold', 'Done', 'Blind'].map(addLot),
    );
    const all = { fresh, graded, roasted, cupped, hold, done, blind } as Record<string, string>;
    for (const id of [graded, roasted, hold, blind]) await grade(id as string);
    for (const id of [roasted, blind]) await roast(id as string);
    await table('Steps', [all.cupped, all.hold, all.done] as string[], 7);
    await table('Still blind', [all.blind as string], 7, false);
    const { coffees } = SessionDetailSchema.parse(
      await read(
        `/v1/sessions/${
          SessionPageSchema.parse(await read('/v1/sessions?find=Steps', judge)).items[0]?.id
        }`,
        judge,
      ),
    );
    for (const [id, verdict] of [
      [all.hold, 'hold'],
      [all.done, 'rejected'],
    ]) {
      const lot = (await read(`/v1/lots/${id}`, owner)) as { gradings: { id: string }[] };
      const basis = {
        score: coffees.find(({ identity }) => identity?.lotId === id)?.id ?? null,
        ecx: null,
        green: lot.gradings[0]?.id ?? null,
      };
      const body = { id: crypto.randomUUID(), ago: 0, verdict, reason: 'Because', basis };
      const answer = await t.call('POST', `/v1/lots/${id}/decisions`, body, owner.cookie);
      expect(answer.status).toBe(201);
    }

    const { items } = LotPageSchema.parse(await read('/v1/lots?limit=100', judge));
    const stepIn = Object.fromEntries(items.map((lot) => [lot.name, stepOf(progressOf(lot))]));
    expect(stepIn).toEqual({
      Fresh: 'grade',
      Graded: 'roast',
      Roasted: 'cup',
      Cupped: 'decide',
      Hold: 'decide',
      Done: 'done',
      Blind: 'cup',
    });
    const { lots } = await home(judge);
    for (const step of ['grade', 'roast', 'cup', 'decide', 'done'] as const) {
      const page = LotPageSchema.parse(await read(`/v1/lots?step=${step}`, judge));
      const names = page.items.map(({ name }) => name).toSorted();
      const expected = Object.keys(stepIn).filter((name) => stepIn[name] === step);
      expect(names, step).toEqual(expected.toSorted());
      expect(lots?.steps[step], step).toBe(expected.length);
    }
    const waiting = async () => (await home(owner)).lots?.toDecide.map(({ name }) => name);
    // The one on hold already has its answer, until somebody finds out something new.
    expect(await waiting()).toEqual(['Cupped']);
    await grade(all.hold as string);
    expect((await waiting())?.toSorted()).toEqual(['Cupped', 'Hold']);
  });
});

describe('the first screen', () => {
  it('shows a cupper no lots, and only the tables of that cupper', async () => {
    const lot = await addLot('Secret name');
    const { id } = await table('Morning', [lot], 0, false);
    const mine = await home(hanna);
    expect(mine.lots).toBeNull();
    expect(mine.tables.find((one) => one.id === id)).toMatchObject({ mineLeft: 1, isHost: false });
    expect(JSON.stringify(mine)).not.toContain('Secret name');
    expect(JSON.stringify(await home(other))).not.toContain(id);
    // An admin sees the table, but the names only after the reveal.
    expect(JSON.stringify(await home(owner))).not.toContain(lot);
  });

  it('brings a question about a locked sheet to the host only', async () => {
    const { id, coffees } = await table('Asked', [await addLot('Asked lot')], 6, false);
    const path = `/v1/sessions/${id}/sheets/${coffees[0]?.id}/correction`;
    const asked = await t.call('POST', path, { reason: 'Wrong cup' }, hanna.cookie);
    expect(asked.ok).toBe(true);
    expect((await home(judge)).asks).toContainEqual({
      sessionId: id,
      sessionName: 'Asked',
      count: 1,
    });
    expect((await home(owner)).asks).toEqual([]);
    expect((await home(hanna)).asks).toEqual([]);
  });

  it('shows the last coffees, best first, and only of tables that this person may open', async () => {
    const [good, better] = [await addLot('Good'), await addLot('Better')];
    await table('First', [good as string], 6);
    await table('Last', [better as string], 8);
    const { latest } = await home(hanna);
    expect(latest.slice(0, 2).map(({ identity }) => identity.name)).toEqual(['Better', 'Good']);
    expect(latest[0]).toMatchObject({ sessionName: 'Last', notes: [{ id: 'jasmine', count: 1 }] });
    expect(latest.length).toBeLessThanOrEqual(6);
    expect((await home(other)).latest).toEqual([]);
    expect((await t.call('GET', '/v1/home')).status).toBe(401);
  });

  it('needs the same number of queries for one table and for many', async () => {
    const count = async () => {
      t.queries.length = 0;
      await home(owner);
      return t.queries.length;
    };
    const before = await count();
    await table('One more', [await addLot('One more')], 7);
    expect(await count()).toBe(before);
  });
});

describe('finding a table', () => {
  const names = async (query: string) =>
    SessionPageSchema.parse(await read(`/v1/sessions?${query}`, judge)).items.map(
      ({ name }) => name,
    );

  it('finds it by its name and by whether it is open', async () => {
    await table('Guji open', [await addLot('Hidden')], 0, false);
    await table('Guji closed', [await addLot('Shown')], 7);
    expect(await names('find=guji')).toEqual(['Guji closed', 'Guji open']);
    expect(await names('find=GUJI&status=scoring')).toEqual(['Guji open']);
    expect(await names('find=guji&status=revealed')).toEqual(['Guji closed']);
    expect(await names('find=%25')).toEqual([]);
  });

  it('never finds it by a coffee, because that would tell what is on it', async () => {
    expect(await names('find=Hidden')).toEqual([]);
  });
});

describe('lots next to each other', () => {
  let lots: string[];
  beforeEach(async () => {
    lots = [await addLot('A'), await addLot('B')];
  });

  it('keeps the order, and averages the blind sheets', async () => {
    const [a = '', b = ''] = lots;
    await table('Compared', [b], 7);
    const { lots: found } = ComparisonSchema.parse(
      await read(`/v1/lots/compare?ids=${b},${a}`, judge),
    );
    expect(found.map(({ name }) => name)).toEqual(['B', 'A']);
    expect(found[0]?.cup).toMatchObject({ cuppers: 1, profile: { flavor: 7, overall: 7 } });
    expect(found[1]?.cup).toBeNull();
  });

  it('is only for judges and admins, and only for lots that exist', async () => {
    const status = async (ids: string, who = judge) =>
      (await t.call('GET', `/v1/lots/compare?ids=${ids}`, undefined, who.cookie)).status;
    expect(await status(lots.join(','), hanna)).toBe(403);
    expect(await status(`${lots[0]},nothing`)).toBe(404);
    expect(await status(lots[0] ?? '')).toBe(400);
  });
});

describe('tables for Excel', () => {
  it('keeps every text a text', () => {
    expect(csv([['=1+1', 'a, "b"', -2, null, 'Sh\u00e4gi']])).toBe(
      `\uFEFF'=1+1,"a, ""b""",-2,,Sh\u00e4gi\r\n`,
    );
  });

  it('gives the store to judges, and one row for each lot', async () => {
    await addLot('=HYPERLINK("x")');
    const answer = await t.call('GET', '/v1/sheets/lots', undefined, judge.cookie);
    expect(answer.headers.get('content-type')).toContain('text/csv');
    expect(answer.headers.get('content-disposition')).toContain('Coffee lots.csv');
    const lines = (await answer.text()).trimEnd().split('\r\n');
    const { items } = LotPageSchema.parse(await read('/v1/lots?limit=100', judge));
    expect(lines).toHaveLength(items.length + 1);
    expect(lines[1]).toMatch(/^"'=HYPERLINK\(""x""\)"/);
    expect((await t.call('GET', '/v1/sheets/lots', undefined, hanna.cookie)).status).toBe(403);
  });

  it('gives the scores after the reveal, and never before it', async () => {
    const open = await table('Open sheet', [await addLot('Closed name')], 7, false);
    const path = `/v1/sheets/sessions/${open.id}`;
    expect((await t.call('GET', path, undefined, judge.cookie)).status).toBe(409);
    await t.call('POST', `/v1/sessions/${open.id}/reveal`, undefined, judge.cookie);
    const [head = '', row = ''] = (
      await (await t.call('GET', path, undefined, hanna.cookie)).text()
    ).split('\r\n');
    expect(head.split(',')).toHaveLength(row.split(',').length + 1);
    expect(row).toContain('Closed name');
    expect(row).toContain('Hanna,yes,7,7,7,7,7,7,7,7,');
    expect((await t.call('GET', path, undefined, other.cookie)).status).toBe(404);
  });
});
