import { AgreementSchema } from '@addis/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sheetOf, testApp } from './helpers.js';

type Person = Awaited<ReturnType<Awaited<ReturnType<typeof testApp>>['join']>>;

let t: Awaited<ReturnType<typeof testApp>>;
let judge: Person;
let hanna: Person;
let dawit: Person;
let stranger: Person;
beforeAll(async () => {
  t = await testApp();
  judge = await t.join('judge@lab.et', 'judge', 'Judge');
  hanna = await t.join('hanna@lab.et', 'cupper', 'Hanna');
  dawit = await t.join('dawit@lab.et', 'cupper', 'Dawit');
  stranger = await t.join('other@lab.et', 'cupper', 'Other');
});
afterAll(() => t?.close());

/** Cups one table. Each person gives every coffee the same rating. */
async function cup(name: string, howMany: number, ratings: [Person, number][], reveal = true) {
  const coffees = Array.from({ length: howMany }, () => ({ name, origin: '', process: 'washed' }));
  const cupperIds = ratings.map(([person]) => person.id);
  const table = { name: 'Table', protocolId: 'cva-affective', coffees, cupperIds };
  const made = await t.call('POST', '/v1/sessions', table, judge.cookie);
  const path = `/v1/sessions/${((await made.json()) as { id: string }).id}`;
  const detail = await (await t.call('GET', path, undefined, judge.cookie)).json();
  const ids = (detail as { coffees: { id: string }[] }).coffees.map((coffee) => coffee.id);
  for (const [person, rating] of ratings) {
    for (const id of ids) {
      const body = { sheet: sheetOf(rating), notes: ['jasmine'], revision: 0 };
      await t.call('PUT', `${path}/sheets/${id}`, body, person.cookie);
      const locked = await t.call(
        'POST',
        `${path}/sheets/${id}/lock`,
        { revision: 1 },
        person.cookie,
      );
      expect(locked.status).toBe(200);
    }
  }
  if (reveal) await t.call('POST', `${path}/reveal`, undefined, judge.cookie);
  return { report: `${path}/coffees/${ids[0]}/report`, path };
}
const get = (path: string, who: Person) => t.call('GET', path, undefined, who.cookie);

describe('a coffee report', () => {
  it('is a PDF file with the name of the coffee, Amharic too', async () => {
    const { report } = await cup('\u12ed\u122d\u130b\u1328\u134c 1/2', 1, [[hanna, 7]]);
    const response = await get(report, hanna);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/pdf');
    const name = encodeURIComponent('\u12ed\u122d\u130b\u1328\u134c');
    const disposition = response.headers.get('content-disposition');
    expect(disposition).toContain(`${name}%201-2%20cupping%20report.pdf`);
    const file = Buffer.from(await response.arrayBuffer()).toString('latin1');
    expect(file.startsWith('%PDF-')).toBe(true);
    expect(file.match(/\/Type \/Page\b/g)).toHaveLength(1);
  });

  it('gives nothing away before the reveal, or to someone who was not there', async () => {
    const open = await cup('Secret', 1, [[hanna, 7]], false);
    const early = await get(open.report, hanna);
    expect(early.status).toBe(409);
    expect(await early.text()).not.toContain('Secret');
    const done = await cup('Kochere', 1, [[hanna, 7]]);
    expect((await get(done.report, stranger)).status).toBe(404);
    expect((await get(`${done.path}/coffees/nope/report`, hanna)).status).toBe(404);
  });

  it('is not made from scores that were not blind', async () => {
    const { report } = await cup('Kochere', 1, [[judge, 9]]);
    expect((await get(report, judge)).status).toBe(409);
  });
});

describe('the agreement of the panel', () => {
  const agreement = async (who: Person) =>
    AgreementSchema.parse(await (await get('/v1/agreement', who)).json()).forms;

  it('compares each cupper with the others, never with the host or an open table', async () => {
    await cup('Too few', 4, [
      [hanna, 7],
      [dawit, 5],
    ]);
    const before = await agreement(judge);
    expect(before[0]?.cuppers[0]).toMatchObject({ coffees: 4, lean: null, distance: null });

    // All 7s make 89.5 and all 5s make 79. The next table turns the difference around.
    await cup('The other way', 2, [
      [hanna, 5],
      [dawit, 7],
      [judge, 1],
    ]);
    await cup(
      'Not revealed',
      1,
      [
        [hanna, 9],
        [dawit, 1],
      ],
      false,
    );
    const [form, ...rest] = await agreement(judge);
    expect(rest).toEqual([]);
    expect(form?.cuppers).toEqual([
      { id: dawit.id, name: 'Dawit', coffees: 6, lean: -3.5, distance: 10.5 },
      { id: hanna.id, name: 'Hanna', coffees: 6, lean: 3.5, distance: 10.5 },
    ]);
  });

  it('shows cuppers only their own numbers', async () => {
    const [form] = await agreement(hanna);
    expect(form?.cuppers.map((cupper) => cupper.name)).toEqual(['Hanna']);
    expect(await agreement(stranger)).toEqual([]);
  });
});
