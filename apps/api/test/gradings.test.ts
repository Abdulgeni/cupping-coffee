import {
  type Green,
  LotDetailSchema,
  type LotFields,
  LotPageSchema,
  type NewGrading,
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
const GREEN: Green = {
  defects: { shell: 7, partialBlack: 3 },
  screens: { '16': 200, '15': 140, '14': 10 },
  moisture: 11.2,
  waterActivity: 0.55,
  color: 'bluishGreen',
  isOdorClean: true,
  remarks: '',
};
const gradingOf = (green: Partial<Green> = {}, ago = 0): NewGrading => ({
  id: crypto.randomUUID(),
  ago,
  green: { ...GREEN, ...green },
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
    grade: null,
    bags: null,
    bagKg: 60,
    moisture: null,
    reference: '',
    remarks: '',
  };
  await t.call('POST', '/v1/lots', { id, lot: fields }, judge.cookie);
  const grade = async (body: unknown, who = judge) =>
    (await t.call('POST', `/v1/lots/${id}/gradings`, body, who.cookie)).status;
  const open = async () =>
    LotDetailSchema.parse(
      await (await t.call('GET', `/v1/lots/${id}`, undefined, judge.cookie)).json(),
    );
  const inList = async () => {
    const page = await (await t.call('GET', '/v1/lots', undefined, judge.cookie)).json();
    return LotPageSchema.parse(page).items.find((item) => item.id === id);
  };
  return { id, grade, open, inList };
}

describe('grading green beans', () => {
  it('stands on the lot, with the person and the time', async () => {
    const { grade, open, inList } = await lot();
    expect((await inList())?.green).toBeNull();
    const body = gradingOf({}, 2 * HOUR);
    expect(await grade(body)).toBe(201);
    const { gradings, moisture } = await open();
    expect(gradings).toEqual([
      { id: body.id, gradedAt: expect.any(String), gradedBy: 'Judge', green: GREEN },
    ]);
    const age = Date.now() - Date.parse(gradings[0]?.gradedAt ?? '');
    expect(Math.abs(age - 2 * HOUR)).toBeLessThan(5000);
    expect(moisture).toBe(11.2);
    expect((await inList())?.green).toEqual({ category1: 0, category2: 2, isWithin: true });
  });

  it('counts the newest one, also when an older one arrives later', async () => {
    const { grade, open, inList } = await lot();
    await grade(gradingOf({ defects: { fullBlack: 2 }, moisture: 12 }));
    await grade(gradingOf({ defects: {}, moisture: 10 }, 24 * HOUR), other);
    const { gradings, moisture } = await open();
    expect(gradings.map((one) => one.gradedBy)).toEqual(['Judge', 'Other']);
    expect(moisture).toBe(12);
    expect((await inList())?.green).toEqual({ category1: 2, category2: 0, isWithin: false });
  });

  it('keeps the moisture of the lot when nobody measured it now', async () => {
    const { grade, open } = await lot();
    await grade(gradingOf({}, HOUR));
    await grade(gradingOf({ moisture: null }));
    expect((await open()).moisture).toBe(11.2);
  });

  it('is saved once when it is sent twice, and nobody can take its id', async () => {
    const { grade, open } = await lot();
    const body = gradingOf();
    expect([await grade(body), await grade(body)]).toEqual([201, 201]);
    expect((await open()).gradings).toHaveLength(1);
    expect(await grade(body, other)).toBe(409);
    expect(await (await lot()).grade(body)).toBe(409);
  });

  it('refuses cuppers, unknown lots and wrong numbers', async () => {
    const { grade } = await lot();
    expect(await grade(gradingOf(), hanna)).toBe(403);
    expect(await grade(gradingOf({ screens: { '16': 100 } }))).toBe(400);
    expect(await grade(gradingOf({ defects: { shell: -1 } }))).toBe(400);
    const nowhere = `/v1/lots/${crypto.randomUUID()}/gradings`;
    expect((await t.call('POST', nowhere, gradingOf(), judge.cookie)).status).toBe(404);
  });
});
