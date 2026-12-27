import {
  type EcxSheet,
  LotDetailSchema,
  type LotFields,
  LotPageSchema,
  type NewEcx,
} from '@addis/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { testApp } from './helpers.js';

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
const SHEET: EcxSheet = {
  kind: 'washed',
  primary: 3,
  secondaryGrams: 28,
  shape: 'good',
  color: 'grayish',
  odor: 'fairlyClean',
  cleanness: 'clean',
  acidity: 'mediumPointed',
  body: 'mediumFull',
  flavor: 'fairlyGood',
  moisture: 11.2,
  screen14: 96,
  remarks: '',
};
const RAW_ONLY = { cleanness: null, acidity: null, body: null, flavor: null };
const sheetOf = (sheet: Partial<EcxSheet> = {}, ago = 0): NewEcx => ({
  id: crypto.randomUUID(),
  ago,
  sheet: { ...SHEET, ...sheet },
});

async function lot() {
  const id = crypto.randomUUID();
  const fields: LotFields = {
    name: 'Kochere',
    region: '',
    place: '',
    station: '',
    process: 'washed',
    variety: '',
    altitudeFrom: null,
    altitudeTo: null,
    harvest: null,
    grade: '1',
    bags: null,
    bagKg: 60,
    moisture: 10.5,
    reference: '',
    remarks: '',
  };
  await t.call('POST', '/v1/lots', { id, lot: fields }, judge.cookie);
  const grade = async (body: unknown, who = judge) =>
    (await t.call('POST', `/v1/lots/${id}/ecx`, body, who.cookie)).status;
  const open = async () =>
    LotDetailSchema.parse(
      await (await t.call('GET', `/v1/lots/${id}`, undefined, judge.cookie)).json(),
    );
  const inList = async () => {
    const page = await (await t.call('GET', '/v1/lots', undefined, judge.cookie)).json();
    return LotPageSchema.parse(page).items.find((item) => item.id === id)?.ecx;
  };
  return { id, grade, open, inList };
}

describe('the ECX grade of a lot', () => {
  it('starts with the raw beans, and is complete after the cup', async () => {
    const { grade, open, inList } = await lot();
    expect(await inList()).toBeNull();
    expect(await grade(sheetOf(RAW_ONLY, 24 * HOUR))).toBe(201);
    expect(await inList()).toBeNull();

    const body = sheetOf();
    expect(await grade(body, other)).toBe(201);
    expect(await inList()).toEqual({ grade: '2', total: 83 });
    const { ecx, grade: declared, moisture } = await open();
    expect(ecx.map((one) => one.gradedBy)).toEqual(['Other', 'Judge']);
    expect(ecx[0]).toMatchObject({ id: body.id, sheet: SHEET });
    // What stands in the papers, and the measured water, belong to somebody else.
    expect([declared, moisture]).toEqual(['1', 10.5]);
  });

  it('counts the newest sheet, also when an older one arrives later', async () => {
    const { grade, inList } = await lot();
    await grade(sheetOf({ primary: 21 }));
    await grade(sheetOf({}, 24 * HOUR));
    expect(await inList()).toEqual({ grade: '2', total: 76 });
  });

  it('is saved once when it is sent twice, and nobody can take its id', async () => {
    const { grade, open } = await lot();
    const body = sheetOf();
    expect([await grade(body), await grade(body)]).toEqual([201, 201]);
    expect((await open()).ecx).toHaveLength(1);
    expect(await grade(body, other)).toBe(409);
    expect(await (await lot()).grade(body)).toBe(409);
  });

  it('refuses cuppers, unknown lots and a sheet that cannot be', async () => {
    const { grade } = await lot();
    expect(await grade(sheetOf(), hanna)).toBe(403);
    expect(await grade(sheetOf({ kind: 'unwashed' }))).toBe(400);
    expect(await grade(sheetOf({ primary: 1.5 }))).toBe(400);
    const nowhere = `/v1/lots/${crypto.randomUUID()}/ecx`;
    expect((await t.call('POST', nowhere, sheetOf(), judge.cookie)).status).toBe(404);
  });
});
