import {
  AgreementSchema,
  HomeSchema,
  type LotFields,
  SessionDetailSchema,
  SessionPageSchema,
  SessionResultsSchema,
} from '@addis/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sheetOf, testApp } from './helpers.js';

type Person = Awaited<ReturnType<Awaited<ReturnType<typeof testApp>>['join']>>;

let t: Awaited<ReturnType<typeof testApp>>;
let host: Person;
let helper: Person;
let hanna: Person;
let stranger: Person;
let owner: { cookie: string };
let lots: string[];

const LOT: LotFields = {
  name: '',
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
const NAMES = ['Uraga', 'Kochere', 'Bensa'];

beforeAll(async () => {
  t = await testApp();
  owner = { cookie: t.ownerCookie };
  host = await t.join('host@lab.et', 'judge', 'Host');
  helper = await t.join('helper@lab.et', 'cupper', 'Helper');
  hanna = await t.join('hanna@lab.et', 'cupper', 'Hanna');
  stranger = await t.join('other@lab.et', 'judge', 'Other');
  lots = [];
  for (const name of NAMES) {
    const id = crypto.randomUUID();
    await t.call('POST', '/v1/lots', { id, lot: { ...LOT, name } }, host.cookie);
    lots.push(id);
  }
});
afterAll(() => t?.close());

const set = async (more: object, cupperIds = [hanna.id]) => {
  const body = {
    name: 'Table',
    protocolId: 'cva-affective',
    coffees: lots.map((lotId) => ({ lotId })),
    cupperIds,
    ...more,
  };
  const answer = await t.call('POST', '/v1/sessions', body, host.cookie);
  return { status: answer.status, id: ((await answer.json()) as { id: string }).id };
};
const raw = async (path: string, who: { cookie: string }) => {
  const answer = await t.call('GET', path, undefined, who.cookie);
  expect(answer.status, path).toBe(200);
  return answer.text();
};
const see = async (id: string, who: { cookie: string }) =>
  SessionDetailSchema.parse(JSON.parse(await raw(`/v1/sessions/${id}`, who)));
const score = async (id: string, who: Person, rating: number) => {
  for (const coffee of (await see(id, who)).coffees) {
    const path = `/v1/sessions/${id}/sheets/${coffee.id}`;
    await t.call('PUT', path, { sheet: sheetOf(rating), notes: [], revision: 0 }, who.cookie);
    const locked = await t.call('POST', `${path}/lock`, { revision: 1 }, who.cookie);
    expect(locked.status).toBe(200);
  }
};
const reveal = (id: string) => t.call('POST', `/v1/sessions/${id}/reveal`, undefined, host.cookie);
const results = async (id: string, who: { cookie: string }) =>
  SessionResultsSchema.parse(JSON.parse(await raw(`/v1/sessions/${id}/results`, who)));

describe('a double-blind table', () => {
  it('gives nobody both a name and its code before the reveal', async () => {
    const { id } = await set({ kind: 'double', helperId: helper.id }, [hanna.id, host.id]);
    const people = { host, helper, hanna, owner };
    for (const [who, person] of Object.entries(people)) {
      const seen = await see(id, person);
      expect(
        seen.coffees.every(({ identity, roast }) => identity === null && roast === null),
        who,
      ).toBe(true);
      expect(seen.nameTags !== null, who).toBe(who === 'host');
      expect(seen.codeTags !== null, who).toBe(who === 'helper');
      const text = await raw(`/v1/sessions/${id}`, person);
      if (who !== 'host') {
        for (const secret of [...NAMES, ...lots]) expect(text, who).not.toContain(secret);
      }
    }

    const { nameTags, coffees } = await see(id, host);
    expect(nameTags?.map(({ tag, identity }) => `${tag} ${identity.name}`)).toEqual([
      'A Uraga',
      'B Kochere',
      'C Bensa',
    ]);
    // The half of the host has nothing of the coffee on the table in it.
    const half = JSON.stringify(nameTags);
    for (const { id: coffeeId, code } of coffees) {
      expect(half).not.toContain(coffeeId);
      // As a whole value: three digits can turn up inside a random id by chance.
      expect(half).not.toContain(`"${code}"`);
    }
    const { codeTags } = await see(id, helper);
    expect(codeTags?.map(({ tag }) => tag)).toEqual(['A', 'B', 'C']);
    expect(codeTags?.map(({ code }) => code).toSorted()).toEqual(
      coffees.map(({ code }) => code).toSorted(),
    );
    // Not in the list of tables, and not on the first screen either.
    for (const path of ['/v1/home', '/v1/sessions']) {
      expect(await raw(path, host)).not.toContain(`"${codeTags?.[0]?.code}"`);
    }
  });

  it('puts the codes in another order than the tags', async () => {
    const orders = new Set<string>();
    for (let i = 0; i < 12; i++) {
      const { id } = await set({ kind: 'double', helperId: helper.id });
      const { codeTags } = await see(id, helper);
      const { coffees } = await see(id, host);
      orders.add(
        coffees.map(({ code }) => codeTags?.find((one) => one.code === code)?.tag).join(''),
      );
    }
    expect(orders.size).toBeGreaterThan(1);
  });

  it('counts the host too, after the reveal, for the lot and for the agreement', async () => {
    const { id } = await set({ kind: 'double', helperId: helper.id }, [hanna.id, host.id]);
    await score(id, hanna, 6);
    await score(id, host, 8);
    await reveal(id);
    const { kind, cuppers, coffees } = await results(id, helper);
    expect(kind).toBe('double');
    expect(cuppers.every(({ isBlind }) => isBlind)).toBe(true);
    const [a, b] = coffees[0]?.scores.map(({ total }) => total) ?? [];
    expect(coffees[0]?.average).toBeCloseTo(((a ?? 0) + (b ?? 0)) / 2);
    const after = await see(id, host);
    expect([after.nameTags, (await see(id, helper)).codeTags]).toEqual([null, null]);
    expect(after.coffees.every(({ identity }) => identity !== null)).toBe(true);
    const lot = JSON.parse(await raw(`/v1/lots/${lots[0]}`, host)) as {
      cuppings: { kind: string; cuppers: number }[];
    };
    expect(lot.cuppings[0]).toMatchObject({ kind: 'double', cuppers: 2 });
    const { forms } = AgreementSchema.parse(JSON.parse(await raw('/v1/agreement', host)));
    expect(forms[0]?.cuppers.map(({ name }) => name)).toContain('Host');
  });

  it('waits for the helper, who says once that the codes are on', async () => {
    const { id } = await set({ kind: 'double', helperId: helper.id });
    const mine = async (who: Person) =>
      SessionPageSchema.parse(JSON.parse(await raw('/v1/sessions', who))).items.find(
        (one) => one.id === id,
      );
    expect(await mine(helper)).toMatchObject({
      waitsForCodes: true,
      isHelper: true,
      mineLeft: null,
    });
    expect(await mine(hanna)).toMatchObject({ waitsForCodes: true, isHelper: false });
    const say = (who: Person) =>
      t.call('POST', `/v1/sessions/${id}/swapped`, undefined, who.cookie);
    expect((await say(host)).status).toBe(404);
    expect((await say(hanna)).status).toBe(404);
    expect((await say(helper)).status).toBe(204);
    const { helper: first } = await see(id, hanna);
    expect(first).toMatchObject({ name: 'Helper', isMe: false });
    expect((await say(helper)).status).toBe(204);
    expect((await see(id, helper)).helper).toEqual({ ...first, isMe: true });
    expect(await mine(hanna)).toMatchObject({ waitsForCodes: false });
    expect((await t.call('GET', `/v1/sessions/${id}`, undefined, stranger.cookie)).status).toBe(
      404,
    );
  });

  it('lets the helper print the cards', async () => {
    const { id } = await set({ kind: 'double', helperId: helper.id });
    const status = async (who: Person) =>
      (await t.call('GET', `/v1/sessions/${id}/cards`, undefined, who.cookie)).status;
    expect([await status(host), await status(helper), await status(hanna)]).toEqual([
      200, 200, 404,
    ]);
  });

  it('needs a helper from the team who is not the host', async () => {
    expect((await set({ kind: 'double' })).status).toBe(400);
    expect((await set({ kind: 'double', helperId: host.id })).status).toBe(400);
    expect((await set({ kind: 'double', helperId: 'nobody' })).status).toBe(400);
    expect((await set({ kind: 'blind', helperId: helper.id })).status).toBe(400);
  });
});

describe('an open table', () => {
  it('shows the names to everybody at it, and never counts for a lot', async () => {
    const id = crypto.randomUUID();
    await t.call('POST', '/v1/lots', { id, lot: { ...LOT, name: 'Only open' } }, host.cookie);
    const { id: table } = await set({ kind: 'open', coffees: [{ lotId: id }] }, [
      hanna.id,
      host.id,
    ]);
    expect((await see(table, hanna)).coffees[0]?.identity?.name).toBe('Only open');
    await score(table, hanna, 6);
    await score(table, host, 8);
    await reveal(table);

    const { kind, coffees } = await results(table, hanna);
    expect(kind).toBe('open');
    expect(coffees[0]?.average).not.toBeNull();
    const lot = JSON.parse(await raw(`/v1/lots/${id}`, host)) as { cuppings: object[] };
    expect(lot.cuppings).toMatchObject([{ kind: 'open', average: null, cuppers: 0 }]);
    const list = JSON.parse(await raw('/v1/lots?find=Only', host)) as { items: object[] };
    expect(list.items).toMatchObject([{ latest: null, cuppings: 0 }]);
    const { latest } = HomeSchema.parse(JSON.parse(await raw('/v1/home', hanna)));
    expect(latest.some(({ sessionId }) => sessionId === table)).toBe(false);
    const report = `/v1/sessions/${table}/coffees/${coffees[0]?.id}/report`;
    expect((await t.call('GET', report, undefined, host.cookie)).status).toBe(200);
  });
});

describe('the codes', () => {
  const codes = async (style: string) => {
    const coffees = Array.from({ length: 12 }, (_, i) => ({
      name: `Coffee ${i}`,
      origin: '',
      process: 'washed',
    }));
    const { id } = await set({ codes: style, coffees });
    return (await see(id, host)).coffees;
  };

  it('are three letters that are far apart and make no word', async () => {
    const all = (await codes('letters')).map(({ code }) => code);
    for (const code of all) expect(code).toMatch(/^[BCDFGHJKLMNPRSTVWXZ]{3}$/);
    for (const [i, a] of all.entries()) {
      for (const b of all.slice(i + 1)) {
        expect([...a].filter((sign, at) => sign !== b[at]).length).toBeGreaterThan(1);
      }
    }
  });

  it('are A to L or 1 to 12, with the coffees behind them in a random order', async () => {
    const letters = await codes('alphabet');
    expect(letters.map(({ code }) => code).join('')).toBe('ABCDEFGHIJKL');
    expect(letters.map(({ identity }) => identity?.name)).not.toEqual(
      Array.from({ length: 12 }, (_, i) => `Coffee ${i}`),
    );
    const numbers = await codes('count');
    expect(numbers.map(({ code }) => code)).toEqual(
      Array.from({ length: 12 }, (_, i) => String(i + 1)),
    );
  });
});

describe('the date and the category', () => {
  it('are kept, found and changed by the host only', async () => {
    const heldAt = '2027-01-04T06:00:00.000Z';
    const { id } = await set({ name: 'Buyers', category: 'preshipment', heldAt });
    expect(await see(id, hanna)).toMatchObject({ category: 'preshipment', heldAt });
    const found = async (category: string) =>
      SessionPageSchema.parse(
        JSON.parse(await raw(`/v1/sessions?category=${category}`, hanna)),
      ).items.map((one) => one.name);
    expect(await found('preshipment')).toEqual(['Buyers']);
    expect(await found('training')).toEqual([]);

    const change = { name: 'Buyers from Berlin', category: 'offer', heldAt: null };
    const patch = (who: Person) => t.call('PATCH', `/v1/sessions/${id}`, change, who.cookie);
    expect((await patch(hanna)).status).toBe(404);
    expect((await patch(host)).status).toBe(204);
    expect(await see(id, hanna)).toMatchObject(change);
  });
});
