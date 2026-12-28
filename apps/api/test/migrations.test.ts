import { readdirSync, readFileSync } from 'node:fs';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, expect, it } from 'vitest';
import {
  correction,
  cuppingSession,
  ecxSheet,
  greenGrading,
  invite,
  lot,
  lotDecision,
  sampleRoast,
  scoreSheet,
  sessionCoffee,
  sessionCupper,
  user,
} from '../src/db/schema.js';
import { migrationsFolder, testDb } from './helpers.js';

let t: Awaited<ReturnType<typeof testDb>>;
beforeAll(async () => {
  t = await testDb();
});
afterAll(() => t?.client.close());

const seed = async () => {
  await t.db.insert(user).values({ id: 'u1', name: 'Owner', email: 'owner@lab.et', role: 'admin' });
  await t.db.insert(invite).values({
    id: 'i1',
    email: 'hanna@lab.et',
    role: 'judge',
    tokenHash: 'hash',
    invitedBy: 'u1',
    expiresAt: new Date(),
  });
  await t.db.insert(cuppingSession).values({
    id: 's1',
    name: 'Morning table',
    protocolId: 'cva-affective',
    protocolVersion: 1,
    recipe: { milliliters: 150, grams: 8.25, celsius: 93, breakAfter: 4 },
    kind: 'open',
    category: 'arrival',
    heldAt: new Date('2026-12-28T08:00:00Z'),
    hostId: 'u1',
  });
  await t.db.insert(lot).values({
    id: 'l1',
    name: 'Kochere',
    region: 'Yirgacheffe',
    place: '',
    station: '',
    process: 'washed',
    variety: '',
    bagKg: 60,
    reference: '',
    remarks: '',
    createdBy: 'u1',
  });
  await t.db.insert(sampleRoast).values({
    id: 'r1',
    lotId: 'l1',
    roast: {
      greenGrams: 100,
      roastedGrams: 86,
      seconds: 570,
      firstCrack: 456,
      color: null,
      problems: [],
      remarks: '',
    },
    roastedBy: 'u1',
    roastedAt: new Date(),
  });
  await t.db.insert(greenGrading).values({
    id: 'g1',
    lotId: 'l1',
    green: {
      defects: { shell: 3 },
      screens: {},
      moisture: null,
      waterActivity: null,
      color: null,
      isOdorClean: null,
      remarks: '',
    },
    gradedBy: 'u1',
    gradedAt: new Date(),
  });
  await t.db.insert(ecxSheet).values({
    id: 'e1',
    lotId: 'l1',
    sheet: {
      kind: 'washed',
      primary: 3,
      secondaryGrams: 28,
      shape: 'good',
      color: 'grayish',
      odor: 'clean',
      cleanness: null,
      acidity: null,
      body: null,
      flavor: null,
      moisture: null,
      screen14: null,
      remarks: '',
    },
    gradedBy: 'u1',
    gradedAt: new Date(),
  });
  await t.db.insert(lotDecision).values({
    id: 'd1',
    lotId: 'l1',
    verdict: 'approved',
    reason: 'Clean and sweet',
    basis: { score: null, ecx: 'e1', green: 'g1' },
    facts: { score: null, ecx: null, green: { isWithin: true } },
    decidedBy: 'u1',
    decidedAt: new Date(),
  });
  await t.db.insert(sessionCoffee).values({
    id: 'c1',
    lotId: 'l1',
    sessionId: 's1',
    code: '417',
    position: 0,
    name: 'Kochere',
    origin: 'Yirgacheffe',
    process: 'washed',
    pouredAt: new Date(),
    roastId: 'r1',
  });
  await t.db.insert(sessionCupper).values({ sessionId: 's1', memberId: 'u1' });
  await t.db.insert(scoreSheet).values({
    id: 'x1',
    coffeeId: 'c1',
    memberId: 'u1',
    sheet: { protocolId: 'cva-affective', protocolVersion: 1, ratings: {}, cups: [] },
    notes: [],
    revision: 1,
  });
  await t.db.insert(correction).values({
    id: 'k1',
    sheetId: 'x1',
    reason: 'A wrong tap',
    total: 84.25,
    sheet: { protocolId: 'cva-affective', protocolVersion: 1, ratings: {}, cups: [] },
    notes: [],
    openedBy: 'u1',
  });
};

const tables = async () => {
  const { rows } = await t.client.query<{ name: string }>(
    `select tablename as name from pg_tables where schemaname = 'public' order by 1`,
  );
  return rows.map((row) => row.name);
};

it('can be undone and applied again on a database with data', async () => {
  await seed();
  const before = await tables();
  const down = readdirSync(`${migrationsFolder}/down`).toSorted().toReversed();
  for (const file of down) {
    await t.client.exec(readFileSync(`${migrationsFolder}/down/${file}`, 'utf8'));
  }
  expect(await tables()).toEqual([]);
  await t.client.exec('truncate drizzle.__drizzle_migrations');
  await migrate(drizzle(t.client), { migrationsFolder });
  expect(await tables()).toEqual(before);
  await seed();
});

it('has a way back for every migration', () => {
  const up = readdirSync(migrationsFolder).filter((file) => file.endsWith('.sql'));
  expect(readdirSync(`${migrationsFolder}/down`).toSorted()).toEqual(up.toSorted());
});

it('refuses a role that does not exist', async () => {
  const query = `insert into "user" (id, name, email, role) values ('x', 'X', 'x@lab.et', 'boss')`;
  await expect(t.client.query(query)).rejects.toThrow('user_role_check');
});

it('refuses a locked sheet without a score', async () => {
  const query = `update score_sheet set locked_at = now()`;
  await expect(t.client.query(query)).rejects.toThrow('score_sheet_lock_check');
});

it('refuses a double-blind table without a helper, or with the host as the helper', async () => {
  await expect(t.client.query(`update cupping_session set kind = 'double'`)).rejects.toThrow(
    'cupping_session_helper_check',
  );
  await expect(
    t.client.query(`update cupping_session set kind = 'double', helper_id = host_id`),
  ).rejects.toThrow('cupping_session_helper_check');
});
