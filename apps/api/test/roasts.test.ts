import {
  LotDetailSchema,
  type LotFields,
  LotPageSchema,
  type Roast,
  SessionDetailSchema,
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

const HOUR = 60 * 60_000;
const ROAST: Roast = {
  greenGrams: 100,
  roastedGrams: 86.5,
  seconds: 570,
  firstCrack: 450,
  color: null,
  problems: [],
  remarks: '',
};
const FIELDS: LotFields = {
  name: 'Kochere',
  region: '',
  place: '',
  station: '',
  process: 'washed',
  variety: '',
  altitudeFrom: null,
  altitudeTo: null,
  harvest: null,
  grade: null,
  bags: null,
  bagKg: 60,
  moisture: null,
  reference: '',
  remarks: '',
};

async function lot() {
  const id = crypto.randomUUID();
  await t.call('POST', '/v1/lots', { id, lot: FIELDS }, judge.cookie);
  const save = async (roastId: string, part: Partial<Roast> = {}, ago = 0, who = judge) =>
    (
      await t.call(
        'PUT',
        `/v1/lots/${id}/roasts/${roastId}`,
        { ago, roast: { ...ROAST, ...part } },
        who.cookie,
      )
    ).status;
  const open = async () =>
    LotDetailSchema.parse(
      await (await t.call('GET', `/v1/lots/${id}`, undefined, judge.cookie)).json(),
    );
  return { id, save, open };
}

async function table(coffee: object) {
  const body = {
    name: 'Table',
    protocolId: 'cva-affective',
    coffees: [coffee],
    cupperIds: [hanna.id],
  };
  const made = await t.call('POST', '/v1/sessions', body, judge.cookie);
  if (made.status !== 201) return { status: made.status };
  const { id } = (await made.json()) as { id: string };
  const read = async (who: Person) => {
    const answer = await t.call('GET', `/v1/sessions/${id}`, undefined, who.cookie);
    return SessionDetailSchema.parse(await answer.json()).coffees[0];
  };
  const reveal = async () => {
    const sheet = `/v1/sessions/${id}/sheets/${(await read(hanna))?.id}`;
    const content = { sheet: sheetOf(7), notes: [], revision: 0 };
    await t.call('PUT', sheet, content, hanna.cookie);
    await t.call('POST', `${sheet}/lock`, { revision: 1 }, hanna.cookie);
    await t.call('POST', `/v1/sessions/${id}/reveal`, undefined, judge.cookie);
  };
  return { status: made.status, id, read, reveal };
}

describe('roasting a sample', () => {
  it('stands on the lot, and can get its color later from somebody else', async () => {
    const { id, save, open } = await lot();
    const roastId = crypto.randomUUID();
    expect(await save(roastId, {}, 2 * HOUR)).toBe(204);
    expect(await save(roastId, { color: 63 }, 2 * HOUR, other)).toBe(204);
    const { roasts } = await open();
    expect(roasts).toEqual([
      {
        id: roastId,
        roastedAt: expect.any(String),
        roastedBy: 'Judge',
        roast: { ...ROAST, color: 63 },
      },
    ]);
    const age = Date.now() - Date.parse(roasts[0]?.roastedAt ?? '');
    expect(Math.abs(age - 2 * HOUR)).toBeLessThan(5000);
    const page = await (await t.call('GET', '/v1/lots', undefined, judge.cookie)).json();
    const inList = LotPageSchema.parse(page).items.find((item) => item.id === id);
    expect(inList?.roast).toEqual(roasts[0]);
  });

  it('shows the newest first, also when an older one arrives later', async () => {
    const { save, open } = await lot();
    const [today, yesterday] = [crypto.randomUUID(), crypto.randomUUID()];
    await save(today);
    await save(yesterday, {}, 24 * HOUR);
    expect((await open()).roasts.map((one) => one.id)).toEqual([today, yesterday]);
  });

  it('refuses cuppers, unknown lots, wrong ids and roasts that cannot be true', async () => {
    const { save } = await lot();
    const roastId = crypto.randomUUID();
    expect(await save(roastId, {}, 0, hanna)).toBe(403);
    expect(await save(roastId, { firstCrack: 900 })).toBe(400);
    expect(await save('not-an-id')).toBe(400);
    expect(await save(roastId)).toBe(204);
    expect(await (await lot()).save(roastId)).toBe(409);
    const nowhere = `/v1/lots/${crypto.randomUUID()}/roasts/${crypto.randomUUID()}`;
    const body = { ago: 0, roast: ROAST };
    expect((await t.call('PUT', nowhere, body, judge.cookie)).status).toBe(404);
  });
});

describe('a roast on the table', () => {
  it('is as hidden as the name, and stays as it is after the reveal', async () => {
    const { id, save } = await lot();
    const roastId = crypto.randomUUID();
    await save(roastId, {}, 10 * HOUR);
    const { read, reveal } = await table({ lotId: id, roastId });
    expect((await read?.(judge))?.roast?.id).toBe(roastId);
    expect((await read?.(hanna))?.roast).toBeNull();
    // The color was measured after the table was set.
    expect(await save(roastId, { color: 62 }, 10 * HOUR)).toBe(204);
    await reveal?.();
    expect((await read?.(hanna))?.roast?.roast.color).toBe(62);
    expect(await save(roastId, { color: 99 })).toBe(423);
  });

  it('has to be a roast of that lot', async () => {
    const [mine, theirs] = [await lot(), await lot()];
    const roastId = crypto.randomUUID();
    await theirs.save(roastId);
    expect((await table({ lotId: mine.id, roastId })).status).toBe(400);
    expect((await table({ lotId: mine.id, roastId: crypto.randomUUID() })).status).toBe(400);
  });

  it('is unknown when an older app sets the table', async () => {
    const { id, save } = await lot();
    await save(crypto.randomUUID());
    const { read } = await table({ lotId: id });
    expect((await read?.(judge))?.roast).toBeNull();
  });
});
