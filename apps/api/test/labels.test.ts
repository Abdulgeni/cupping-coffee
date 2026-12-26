import type { SessionDetail } from '@addis/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { testApp } from './helpers.js';

type Person = Awaited<ReturnType<Awaited<ReturnType<typeof testApp>>['join']>>;

let t: Awaited<ReturnType<typeof testApp>>;
let judge: Person;
let hanna: Person;
const lotId = crypto.randomUUID();
beforeAll(async () => {
  t = await testApp();
  judge = await t.join('judge@lab.et', 'judge', 'Judge');
  hanna = await t.join('hanna@lab.et', 'cupper', 'Hanna');
  const lot = {
    name: '\u12ee\u127c\u1228 Kochere 1/2',
    region: 'Yirgacheffe',
    place: '',
    station: 'Hafursa washing station',
    process: 'washed',
    variety: '',
    altitudeFrom: null,
    altitudeTo: null,
    harvest: 2026,
    grade: '1',
    bags: null,
    bagKg: 60,
    moisture: null,
    reference: 'AE-0126',
    remarks: '',
  };
  const made = await t.call('POST', '/v1/lots', { id: lotId, lot }, judge.cookie);
  expect(made.status).toBe(201);
});
afterAll(() => t?.close());

const get = (path: string, who: Person) => t.call('GET', path, undefined, who.cookie);
const pages = (pdf: string) => pdf.match(/\/Type \/Page\b/g)?.length;

describe('labels for a lot', () => {
  it('come as a PDF with ten on a page', async () => {
    const one = await get(`/v1/lots/${lotId}/labels`, judge);
    expect(one.headers.get('content-type')).toBe('application/pdf');
    expect(decodeURIComponent(one.headers.get('content-disposition') ?? '')).toContain(
      'Kochere 1-2 labels.pdf',
    );
    expect(pages(await one.text())).toBe(1);
    const more = await get(`/v1/lots/${lotId}/labels?count=11`, judge);
    expect(pages(await more.text())).toBe(2);
  });

  it('are not for cuppers, and not without an end', async () => {
    expect((await get(`/v1/lots/${lotId}/labels`, hanna)).status).toBe(403);
    expect((await get(`/v1/lots/${lotId}/labels?count=101`, judge)).status).toBe(400);
    expect((await get('/v1/lots/nothing/labels', judge)).status).toBe(404);
  });
});

it('gives the cards of a table only to the host', async () => {
  const table = {
    name: 'Morning table',
    protocolId: 'cva-affective',
    coffees: [{ lotId }, { name: 'Uraga', origin: 'Guji', process: 'natural' }],
    cupperIds: [hanna.id],
  };
  const made = await t.call('POST', '/v1/sessions', table, judge.cookie);
  const { id } = (await made.json()) as Pick<SessionDetail, 'id'>;
  const cards = await get(`/v1/sessions/${id}/cards`, judge);
  expect(cards.status).toBe(200);
  expect(pages(await cards.text())).toBe(1);
  expect((await get(`/v1/sessions/${id}/cards`, hanna)).status).toBe(404);
});
