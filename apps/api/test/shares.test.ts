import {
  SessionDetailSchema,
  SharedReportSchema,
  ShareLinkSchema,
  ShareStateSchema,
} from '@addis/contracts';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { reportLink } from '../src/db/schema.js';
import { sheetOf, testApp } from './helpers.js';

type App = Awaited<ReturnType<typeof testApp>>;
type Person = Awaited<ReturnType<App['join']>>;

let t: App;
let judge: Person;
let hanna: Person;
let other: Person;
beforeAll(async () => {
  t = await testApp();
  judge = await t.join('judge@lab.et', 'judge', 'Judge');
  hanna = await t.join('hanna@lab.et', 'cupper', 'Hanna Bekele');
  other = await t.join('other@lab.et', 'judge', 'Other');
});
afterAll(() => t?.close());

/** Cups one coffee and gives the address of its link for buyers. */
async function cup(app: App, host: Person, cupper: Person, reveal = true) {
  const coffees = [{ name: 'Kochere', origin: 'Yirgacheffe', process: 'washed' }];
  const table = {
    name: 'Buyer table',
    protocolId: 'cva-affective',
    coffees,
    cupperIds: [cupper.id],
  };
  const made = await app.call('POST', '/v1/sessions', table, host.cookie);
  const path = `/v1/sessions/${((await made.json()) as { id: string }).id}`;
  const detail = await app.call('GET', path, undefined, host.cookie);
  const id = SessionDetailSchema.parse(await detail.json()).coffees[0]?.id ?? '';
  const sheet = { sheet: sheetOf(7), notes: ['jasmine'], revision: 0 };
  await app.call('PUT', `${path}/sheets/${id}`, sheet, cupper.cookie);
  await app.call('POST', `${path}/sheets/${id}/lock`, { revision: 1 }, cupper.cookie);
  if (reveal) await app.call('POST', `${path}/reveal`, undefined, host.cookie);
  return { path, share: `${path}/coffees/${id}/share` };
}

const make = async (app: App, share: string, who: Person) => {
  const answer = await app.call('POST', share, undefined, who.cookie);
  expect(answer.status).toBe(200);
  return ShareLinkSchema.parse(await answer.json());
};
/** Opens the link like the page of a buyer: with the secret and nothing else. */
const open = (app: App, token: string) => app.call('POST', '/v1/shared-report', { token });
const download = (app: App, token: string) => app.call('POST', '/v1/shared-report/pdf', { token });
const state = async (share: string, who: Person) =>
  ShareStateSchema.parse(await (await t.call('GET', share, undefined, who.cookie)).json());

describe('a link for a buyer', () => {
  it('opens one coffee without an account, and names nobody', async () => {
    const { share } = await cup(t, judge, hanna);
    expect(await state(share, judge)).toEqual({ share: null, withScores: false });
    const link = await make(t, share, judge);
    expect(link.link).toBe(`http://localhost:3000/report#${link.token}`);
    expect((await state(share, judge)).share).toMatchObject({ madeBy: 'Judge' });

    const answer = await open(t, link.token);
    expect(answer.status).toBe(200);
    expect(answer.headers.get('cache-control')).toBe('no-store');
    const text = await answer.text();
    expect(text).not.toContain('Hanna');
    expect(text).not.toContain('Buyer table');
    const report = SharedReportSchema.parse(JSON.parse(text));
    expect(report).toMatchObject({
      name: 'Kochere',
      place: 'Washed, Yirgacheffe',
      cuppers: 1,
      notes: ['jasmine'],
    });
    const file = await download(t, link.token);
    expect(file.headers.get('content-type')).toBe('application/pdf');
    expect(Buffer.from(await file.arrayBuffer()).toString('latin1', 0, 5)).toBe('%PDF-');
  });

  it('keeps CVA scores in the lab until the SCA agreed', async () => {
    const { share } = await cup(t, judge, hanna);
    const { token } = await make(t, share, judge);
    const report = SharedReportSchema.parse(await (await open(t, token)).json());
    expect(report.scores).toBeNull();
    expect(report.lines.join(' ')).toContain('This copy has no scores');
    expect(report.lines.join(' ')).not.toContain('CVA');
  });

  it('shows them when the lab says that the SCA agreed', async () => {
    const agreed = await testApp({ shareCva: true });
    try {
      const host = await agreed.join('judge@lab.et', 'judge', 'Judge');
      const cupper = await agreed.join('hanna@lab.et', 'cupper', 'Hanna');
      const { share } = await cup(agreed, host, cupper);
      const { token } = await make(agreed, share, host);
      const report = SharedReportSchema.parse(await (await open(agreed, token)).json());
      expect(report.scores?.average).toBe(89.5);
      expect(report.scores?.profile).toHaveLength(8);
    } finally {
      await agreed.close();
    }
  });

  it('is made by a judge or an admin who was there, after the reveal', async () => {
    const waiting = await cup(t, judge, hanna, false);
    const early = await t.call('POST', waiting.share, undefined, judge.cookie);
    expect(early.status).toBe(409);
    const { share } = await cup(t, judge, hanna);
    expect((await t.call('POST', share, undefined, hanna.cookie)).status).toBe(403);
    expect((await t.call('POST', share, undefined, other.cookie)).status).toBe(404);
    expect((await t.call('POST', share)).status).toBe(401);
    await make(t, share, { ...judge, cookie: t.ownerCookie });
  });

  it('stops when it is replaced, turned off or too old', async () => {
    const { share } = await cup(t, judge, hanna);
    const first = await make(t, share, judge);
    const second = await make(t, share, judge);
    expect((await open(t, first.token)).status).toBe(404);
    expect((await open(t, second.token)).status).toBe(200);
    expect((await t.call('DELETE', share, undefined, judge.cookie)).status).toBe(204);
    expect((await open(t, second.token)).status).toBe(404);
    expect((await download(t, second.token)).status).toBe(404);

    const third = await make(t, share, judge);
    await t.db.update(reportLink).set({ expiresAt: new Date(Date.now() - 1000) });
    expect((await open(t, third.token)).status).toBe(404);
    expect((await state(share, judge)).share).toBeNull();
    expect((await open(t, 'x'.repeat(43))).status).toBe(404);
    expect((await open(t, 'short')).status).toBe(400);
  });

  it('stops when the person who made it leaves the team', async () => {
    const leaver = await t.join('leaver@lab.et', 'judge', 'Leaver');
    const { share } = await cup(t, leaver, hanna);
    const { token } = await make(t, share, leaver);
    const gone = await t.call('DELETE', `/v1/members/${leaver.id}`, undefined, t.ownerCookie);
    expect(gone.status).toBe(204);
    expect((await open(t, token)).status).toBe(404);
  });

  it('draws only so many PDF files in a while', async () => {
    const { share } = await cup(t, judge, hanna);
    const { token } = await make(t, share, judge);
    const statuses: number[] = [];
    for (let i = 0; i < 21; i++) statuses.push((await download(t, token)).status);
    expect(statuses.filter((status) => status === 200)).toHaveLength(20);
    expect(statuses.at(-1)).toBe(429);
  }, 60_000);

  it('keeps no secret in the database', async () => {
    const { share } = await cup(t, judge, hanna);
    const { token } = await make(t, share, judge);
    const rows = await t.db.select().from(reportLink).where(eq(reportLink.madeBy, judge.id));
    expect(JSON.stringify(rows)).not.toContain(token);
  });
});
