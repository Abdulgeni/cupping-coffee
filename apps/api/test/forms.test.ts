import {
  AgreementSchema,
  ComparisonSchema,
  LotDetailSchema,
  OwnFormSchema,
  OwnFormsSchema,
  SessionDetailSchema,
} from '@addis/contracts';
import { type Protocol, ProtocolPageSchema, ProtocolSchema, type Sheet } from '@addis/protocols';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { testApp } from './helpers.js';

type App = Awaited<ReturnType<typeof testApp>>;
type Person = Awaited<ReturnType<App['join']>>;

let t: App;
let owner: string;
let judge: Person;
let hanna: Person;
beforeAll(async () => {
  t = await testApp();
  owner = t.ownerCookie;
  judge = await t.join('judge@lab.et', 'judge', 'Judge');
  hanna = await t.join('hanna@lab.et', 'cupper', 'Hanna');
});
afterAll(() => t?.close());

const HOUSE = {
  name: 'House form',
  scale: '1-5',
  cups: 3,
  parts: [{ label: 'Smell' }, { label: 'Taste' }],
  checks: [{ label: 'Clean' }],
};
const make = async (form: object) => {
  const answer = await t.call('POST', '/v1/forms', form, owner);
  expect(answer.status).toBe(201);
  return OwnFormSchema.parse(await answer.json());
};
const listed = async () =>
  ProtocolPageSchema.parse(
    await (await t.call('GET', '/v1/protocols?limit=50', undefined, hanna.cookie)).json(),
  ).items;
const formOf = async (id: string) =>
  ProtocolSchema.parse(
    await (await t.call('GET', `/v1/protocols/${id}`, undefined, hanna.cookie)).json(),
  );

/** Every part gets the same rating, and every cup passes. */
const sheet = (form: Protocol, rating: number, mark = 'same'): Sheet => ({
  protocolId: form.id,
  protocolVersion: form.version,
  ratings: Object.fromEntries(
    form.sections.filter((s) => s.kind === 'scale').map(({ id }) => [id, rating]),
  ),
  cups: Array.from({ length: form.cups }, (_, i) => ({
    mark: i === 0 ? mark : 'same',
    failed: [],
  })),
});

const TYPED = [{ name: 'Kochere', origin: 'Yirgacheffe', process: 'washed' }];
async function cup(form: Protocol, rating: number, mark?: string, coffees: object[] = TYPED) {
  const table = {
    name: 'House table',
    protocolId: form.id,
    coffees,
    cupperIds: [hanna.id],
  };
  const made = await t.call('POST', '/v1/sessions', table, judge.cookie);
  expect(made.status).toBe(201);
  const path = `/v1/sessions/${((await made.json()) as { id: string }).id}`;
  const see = async () =>
    SessionDetailSchema.parse(await (await t.call('GET', path, undefined, judge.cookie)).json());
  const coffee = (await see()).coffees[0]?.id ?? '';
  const saved = { sheet: sheet(form, rating, mark), notes: [], revision: 0 };
  expect((await t.call('PUT', `${path}/sheets/${coffee}`, saved, hanna.cookie)).status).toBe(200);
  const locked = await t.call(
    'POST',
    `${path}/sheets/${coffee}/lock`,
    { revision: 1 },
    hanna.cookie,
  );
  const { total } = (await locked.json()) as { total: number };
  await t.call('POST', `${path}/reveal`, undefined, judge.cookie);
  return { see, total, path, coffee };
}

describe('the forms of the lab', () => {
  it('are made by admins only', async () => {
    for (const person of [judge, hanna]) {
      expect((await t.call('GET', '/v1/forms', undefined, person.cookie)).status).toBe(403);
      expect((await t.call('POST', '/v1/forms', HOUSE, person.cookie)).status).toBe(403);
    }
    expect((await t.call('GET', '/v1/forms')).status).toBe(401);
  });

  it('refuses what cannot be scored', async () => {
    for (const wrong of [
      { ...HOUSE, parts: [] },
      { ...HOUSE, parts: [{ label: 'Taste' }, { label: 'taste' }] },
      { ...HOUSE, scale: '0-100' },
      { ...HOUSE, cups: 0 },
      { ...HOUSE, name: 'CVA affective' },
    ]) {
      expect((await t.call('POST', '/v1/forms', wrong, owner)).status).toBe(400);
    }
  });

  it('scores a table out of 100, and keeps old tables as they were', async () => {
    const made = await make(HOUSE);
    const first = await formOf(made.id);
    expect((await listed()).map(({ name }) => name)).toContain('House form');

    // Two parts of 5 and three cups of 2 points are 16 points, and that is 100.
    expect((await cup(first, 5)).total).toBe(100);
    // 4 and 4 and 6 of 16 are 87.5, less 4 for one fault.
    const old = await cup(first, 4, 'fault');
    expect(old.total).toBe(83.5);

    const change = {
      version: 1,
      name: 'House form',
      cups: 3,
      parts: [{ id: made.parts[0]?.id, label: 'Aroma' }, { label: 'Body' }],
      checks: made.checks,
    };
    const answer = await t.call('PUT', `/v1/forms/${made.id}`, change, owner);
    const next = OwnFormSchema.parse(await answer.json());
    expect(next.version).toBe(2);
    // A kept part is the same part, and a removed id is not used again.
    expect(next.parts.map(({ id }) => id)).toEqual(['p1', 'p3']);
    // Sent twice, or saved without a change, it stays one version.
    const again = { ...change, version: 2, parts: next.parts };
    const same = await t.call('PUT', `/v1/forms/${made.id}`, again, owner);
    expect(OwnFormSchema.parse(await same.json()).version).toBe(2);
    // Somebody who still looks at version 1 cannot write over version 2.
    expect((await t.call('PUT', `/v1/forms/${made.id}`, change, owner)).status).toBe(409);

    const table = await old.see();
    expect(table.protocol.version).toBe(1);
    expect(table.protocol.sections.map(({ label }) => label)).toEqual(['Smell', 'Taste', 'Clean']);
    expect((await formOf(made.id)).version).toBe(2);
  });

  it('is retired without breaking what was cupped with it', async () => {
    const made = await make({ ...HOUSE, name: 'Short lived' });
    const form = await formOf(made.id);
    const table = await cup(form, 3);
    expect((await t.call('DELETE', `/v1/forms/${made.id}`, undefined, owner)).status).toBe(204);

    expect((await listed()).map(({ id }) => id)).not.toContain(made.id);
    const own = await t.call('GET', '/v1/forms', undefined, owner);
    expect(OwnFormsSchema.parse(await own.json()).forms.map(({ id }) => id)).not.toContain(made.id);
    expect((await table.see()).protocol.name).toBe('Short lived');
    const refused = await t.call(
      'POST',
      '/v1/sessions',
      {
        name: 'Too late',
        protocolId: made.id,
        coffees: [{ name: 'Kochere', origin: 'Yirgacheffe', process: 'washed' }],
        cupperIds: [hanna.id],
      },
      judge.cookie,
    );
    expect(refused.status).toBe(400);
    for (const file of [`${table.path}/coffees/${table.coffee}/report`]) {
      expect((await t.call('GET', file, undefined, judge.cookie)).status).toBe(200);
    }
  });

  it('shows in the lot history, the comparison and the agreement', async () => {
    const made = await make({ ...HOUSE, name: 'Lot form' });
    const form = await formOf(made.id);
    const id = crypto.randomUUID();
    const lot = {
      name: 'Kochere Hafursa',
      region: 'Yirgacheffe',
      place: '',
      station: '',
      process: 'washed',
      variety: '',
      altitudeFrom: null,
      altitudeTo: null,
      harvest: 2026,
      grade: null,
      bags: null,
      bagKg: 60,
      moisture: null,
      reference: '',
      remarks: '',
    };
    expect((await t.call('POST', '/v1/lots', { id, lot }, judge.cookie)).status).toBe(201);
    await cup(form, 4, undefined, [{ lotId: id }]);
    const detail = await t.call('GET', `/v1/lots/${id}`, undefined, judge.cookie);
    const names = LotDetailSchema.parse(await detail.json()).cuppings.map((c) => c.form.name);
    expect(names).toEqual(['Lot form']);
    const other = crypto.randomUUID();
    const second = { id: other, lot: { ...lot, name: 'Bensa' } };
    expect((await t.call('POST', '/v1/lots', second, judge.cookie)).status).toBe(201);
    const compared = await t.call(
      'GET',
      `/v1/lots/compare?ids=${id},${other}`,
      undefined,
      judge.cookie,
    );
    expect(ComparisonSchema.parse(await compared.json()).lots[0]?.cup?.form.name).toBe('Lot form');
    const agreement = await t.call('GET', '/v1/agreement', undefined, judge.cookie);
    expect(AgreementSchema.safeParse(await agreement.json()).success).toBe(true);
  });
});
