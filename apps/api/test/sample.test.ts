import { count } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cuppingSession, lot, scoreSheet, user } from '../src/db/schema.js';
import { addSample, removeSample } from '../src/sample/sample-data.js';
import { testApp } from './helpers.js';

let lab: Awaited<ReturnType<typeof testApp>>;
beforeAll(async () => {
  lab = await testApp();
}, 60_000);
afterAll(() => lab.close());

const size = async () => {
  const of = async (table: typeof lot | typeof user | typeof cuppingSession | typeof scoreSheet) =>
    (await lab.db.select({ n: count() }).from(table))[0]?.n;
  return [await of(lot), await of(user), await of(cuppingSession), await of(scoreSheet)];
};

describe('the sample data', () => {
  it('goes in, starts over, and comes out without a trace', async () => {
    const before = await size();
    await addSample(lab.db);
    const full = await size();
    expect(full).toEqual([7, (before[1] ?? 0) + 3, 3, 30]);
    await addSample(lab.db);
    expect(await size()).toEqual(full);
    await removeSample(lab.db);
    expect(await size()).toEqual(before);
  }, 60_000);

  it('gives the panel page enough shared coffees, and one table to score live', async () => {
    await addSample(lab.db);
    const get = async <T>(path: string) =>
      (await (await lab.call('GET', path, undefined, lab.ownerCookie)).json()) as T;
    expect((await lab.call('GET', '/v1/agreement', undefined, lab.ownerCookie)).status).toBe(200);
    const sessions = await get<{ items: { name: string; status: string }[] }>('/v1/sessions');
    const live = sessions.items.find((s) => s.status === 'scoring');
    expect(live?.name).toBe('Live demo table (sample)');
    await removeSample(lab.db);
  }, 60_000);

  it('removes nothing when the team used a sample coffee for its own table', async () => {
    await addSample(lab.db);
    const get = async <T>(path: string) =>
      (await (await lab.call('GET', path, undefined, lab.ownerCookie)).json()) as T;
    const lots = await get<{ items: { id: string }[] }>('/v1/lots');
    const me = await get<{ id: string }>('/v1/me');
    const made = await lab.call(
      'POST',
      '/v1/sessions',
      {
        name: 'Our own table',
        protocolId: 'cva-affective',
        coffees: [{ lotId: lots.items[0]?.id }],
        cupperIds: [me.id],
      },
      lab.ownerCookie,
    );
    expect(made.status).toBe(201);
    const full = await size();
    await expect(removeSample(lab.db)).rejects.toThrow('Our own table');
    await expect(addSample(lab.db)).rejects.toThrow('Our own table');
    expect(await size()).toEqual(full);
  }, 60_000);
});
