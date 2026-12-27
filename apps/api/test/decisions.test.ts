import {
  type Basis,
  LotDetailSchema,
  LotPageSchema,
  type NewDecision,
  SessionDetailSchema,
  weigh,
} from '@addis/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sheetOf, testApp } from './helpers.js';

type Person = Awaited<ReturnType<Awaited<ReturnType<typeof testApp>>['join']>>;

let t: Awaited<ReturnType<typeof testApp>>;
let boss: Person;
let judge: Person;
let hanna: Person;
beforeAll(async () => {
  t = await testApp();
  boss = await t.join('boss@lab.et', 'admin', 'Boss');
  judge = await t.join('judge@lab.et', 'judge', 'Judge');
  hanna = await t.join('hanna@lab.et', 'cupper', 'Hanna');
});
afterAll(() => t?.close());

const NOTHING: Basis = { score: null, ecx: null, green: null };
const decisionOf = (change: Partial<NewDecision> = {}): NewDecision => ({
  id: crypto.randomUUID(),
  ago: 0,
  verdict: 'approved',
  reason: 'Clean and sweet',
  basis: NOTHING,
  ...change,
});

async function lot() {
  const id = crypto.randomUUID();
  const fields = {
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
  const decide = async (body: unknown, who = boss) =>
    (await t.call('POST', `/v1/lots/${id}/decisions`, body, who.cookie)).status;
  const open = async () =>
    LotDetailSchema.parse(
      await (await t.call('GET', `/v1/lots/${id}`, undefined, judge.cookie)).json(),
    );
  const inList = async () => {
    const page = await (await t.call('GET', '/v1/lots', undefined, judge.cookie)).json();
    return LotPageSchema.parse(page).items.find((item) => item.id === id)?.verdict;
  };
  const grade = async (defects: object) => {
    const green = {
      defects,
      screens: {},
      moisture: null,
      waterActivity: null,
      color: null,
      isOdorClean: null,
      remarks: '',
    };
    const body = { id: crypto.randomUUID(), ago: 0, green };
    await t.call('POST', `/v1/lots/${id}/gradings`, body, judge.cookie);
  };
  return { id, decide, open, inList, grade };
}

/** Puts a lot on a table, and lets Hanna score it. */
async function cup(lotId: string) {
  const table = {
    name: 'Table',
    protocolId: 'cva-affective',
    coffees: [{ lotId }],
    cupperIds: [hanna.id],
  };
  const made = await t.call('POST', '/v1/sessions', table, judge.cookie);
  const path = `/v1/sessions/${((await made.json()) as { id: string }).id}`;
  const detail = SessionDetailSchema.parse(
    await (await t.call('GET', path, undefined, judge.cookie)).json(),
  );
  const sheet = `${path}/sheets/${detail.coffees[0]?.id}`;
  await t.call('PUT', sheet, { sheet: sheetOf(7), notes: [], revision: 0 }, hanna.cookie);
  const locked = await t.call('POST', `${sheet}/lock`, { revision: 1 }, hanna.cookie);
  expect(locked.status).toBeLessThan(300);
  return () => t.call('POST', `${path}/reveal`, undefined, judge.cookie);
}

describe('a decision about a lot', () => {
  it('stands on the lot with its reason, and keeps the facts of that day', async () => {
    const { decide, open, inList, grade } = await lot();
    expect(await inList()).toBeNull();
    await grade({});
    const { basis } = weigh(await open());
    const body = decisionOf({ basis });
    expect(await decide(body)).toBe(201);
    expect(await inList()).toBe('approved');

    await grade({ fullBlack: 2 });
    const { decisions } = await open();
    expect(decisions).toEqual([
      {
        id: body.id,
        decidedAt: expect.any(String),
        decidedBy: 'Boss',
        verdict: 'approved',
        reason: 'Clean and sweet',
        basis,
        facts: { score: null, ecx: null, green: { isWithin: true } },
      },
    ]);
  });

  it('refuses somebody who has not seen the newest facts', async () => {
    const { decide, open, grade } = await lot();
    await grade({ fullBlack: 2 });
    expect(await decide(decisionOf())).toBe(409);
    expect((await open()).decisions).toEqual([]);
    expect(await decide(decisionOf({ basis: weigh(await open()).basis }))).toBe(201);
  });

  it('takes an older decision that was right when it was made', async () => {
    const { decide, open, grade } = await lot();
    await grade({});
    // The phone decided an hour ago without internet, before anybody graded the beans.
    expect(await decide(decisionOf({ verdict: 'hold', ago: 60 * 60_000 }))).toBe(201);
    const { decisions } = await open();
    expect(decisions[0]?.facts.green).toBeNull();
    // But nobody can have seen a grading that does not exist.
    const basis = { ...NOTHING, green: 'something' };
    expect(await decide(decisionOf({ basis, ago: 60 * 60_000 }))).toBe(409);
  });

  it('gives nothing away about a table that is still blind', async () => {
    const { id, decide, open } = await lot();
    const reveal = await cup(id);
    expect(await decide(decisionOf({ verdict: 'hold' }))).toBe(201);
    await reveal();
    expect(await decide(decisionOf())).toBe(409);
    const { basis, facts } = weigh(await open());
    expect(facts.score).toMatchObject({ cuppers: 1 });
    expect(await decide(decisionOf({ basis }))).toBe(201);
    expect((await open()).decisions.map((one) => one.verdict)).toEqual(['approved', 'hold']);
  });

  it('is saved once when it is sent twice, also when something new came in between', async () => {
    const { decide, open, grade } = await lot();
    const body = decisionOf();
    expect(await decide(body)).toBe(201);
    await grade({});
    expect(await decide(body)).toBe(201);
    expect((await open()).decisions).toHaveLength(1);
    expect(await (await lot()).decide(body)).toBe(409);
  });

  it('is only for admins, and needs a reason and a lot', async () => {
    const { decide } = await lot();
    expect(await decide(decisionOf(), judge)).toBe(403);
    expect(await decide(decisionOf(), hanna)).toBe(403);
    expect(await decide(decisionOf({ reason: ' ' }))).toBe(400);
    const nowhere = `/v1/lots/${crypto.randomUUID()}/decisions`;
    expect((await t.call('POST', nowhere, decisionOf(), boss.cookie)).status).toBe(404);
  });
});
