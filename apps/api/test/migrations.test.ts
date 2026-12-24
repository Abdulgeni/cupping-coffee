import { readdirSync, readFileSync } from 'node:fs';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { invite, user } from '../src/db/schema.js';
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
