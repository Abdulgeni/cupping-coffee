import { ProtocolPageSchema, ProtocolSchema, ScoreSchema } from '@addis/protocols';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { testApp } from './helpers.js';

let t: Awaited<ReturnType<typeof testApp>>;
beforeAll(async () => {
  t = await testApp();
});
afterAll(() => t?.close());

const get = (path: string) => t.call('GET', path, undefined, t.ownerCookie);
const post = (body: unknown) => t.call('POST', '/v1/scores', body, t.ownerCookie);

const sections = [
  'fragrance',
  'aroma',
  'flavor',
  'aftertaste',
  'acidity',
  'sweetness',
  'mouthfeel',
  'overall',
];
const sheet = {
  protocolId: 'cva-affective',
  protocolVersion: 1,
  ratings: Object.fromEntries(sections.map((s) => [s, 5])),
  cups: Array.from({ length: 5 }, () => ({ mark: 'same', failed: [] })),
};

describe('protocols', () => {
  it('lists forms one page at a time', async () => {
    const first = ProtocolPageSchema.parse(await (await get('/v1/protocols?limit=1')).json());
    expect(first.items.map((p) => p.id)).toEqual(['cva-affective']);
    const cursor = encodeURIComponent(first.nextCursor ?? '');
    const second = ProtocolPageSchema.parse(
      await (await get(`/v1/protocols?limit=1&cursor=${cursor}`)).json(),
    );
    expect(second.items.map((p) => p.id)).toEqual(['sca-2004']);
    expect(second.nextCursor).toBeNull();
  });

  it('refuses a page larger than 50', async () => {
    expect((await get('/v1/protocols?limit=51')).status).toBe(400);
  });

  it('returns one form, or 404', async () => {
    const found = await get('/v1/protocols/sca-2004');
    expect(ProtocolSchema.parse(await found.json()).version).toBe(1);
    expect((await get('/v1/protocols/nothing')).status).toBe(404);
  });
});

describe('scores', () => {
  it('scores a finished sheet', async () => {
    const response = await post(sheet);
    expect(response.status).toBe(200);
    expect(ScoreSchema.parse(await response.json())).toEqual({
      status: 'complete',
      total: 79,
      deductions: 0,
    });
  });

  it.each([
    ['a body that is not a sheet', { hello: 'there' }, 400],
    ['an extra field', { ...sheet, total: 100 }, 400],
    ['a form that does not exist', { ...sheet, protocolVersion: 9 }, 404],
    ['a rating off the scale', { ...sheet, ratings: { ...sheet.ratings, flavor: 12 } }, 422],
  ])('refuses %s', async (_name, body, status) => {
    expect((await post(body)).status).toBe(status);
  });
});

it('reports that it is healthy without a login', async () => {
  expect(await (await t.call('GET', '/health')).json()).toEqual({ status: 'ok' });
  t.queries.length = 0;
  expect(await (await t.call('GET', '/health/live')).json()).toEqual({ status: 'ok' });
  expect(t.queries).toEqual([]);
});
