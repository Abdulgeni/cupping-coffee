import type { Sheet } from '@addis/protocols';
import 'reflect-metadata';
import { randomInt } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import type { Role } from '@addis/contracts';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { createAuth } from '../src/auth/auth.js';
import { createApp } from '../src/create-app.js';
import type { Db } from '../src/db/client.js';
import * as schema from '../src/db/schema.js';
import { MembersService } from '../src/members/members.service.js';

export const migrationsFolder = fileURLToPath(new URL('../drizzle', import.meta.url));
export const WEB = 'http://localhost:3000';
export const OWNER = { name: 'Owner', email: 'owner@lab.et', password: 'a long password' };

/** A real Postgres that lives in memory, so tests need no server and no internet. */
export async function testDb() {
  const client = new PGlite();
  const queries: string[] = [];
  const logger = { logQuery: (query: string) => void queries.push(query) };
  const pglite = drizzle(client, { schema, logger });
  await migrate(pglite, { migrationsFolder });
  return { client, queries, db: pglite as unknown as Db };
}

/** Google says whoever the test wrote in the code, so no test calls Google. */
const fakeGoogle = {
  verifyIdToken: async (token: string) => token.startsWith('{'),
  getUserInfo: async ({ idToken }: { idToken?: string }) => {
    const who = JSON.parse(idToken ?? '{}') as { email: string; verified: boolean };
    const sub = `google-${who.email}`;
    return {
      user: { id: sub, name: 'From Google', email: who.email, emailVerified: who.verified },
      data: { sub } as never,
    };
  },
};
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = input instanceof Request ? input.url : String(input);
  if (!url.startsWith('https://')) return realFetch(input, init);
  if (url !== 'https://oauth2.googleapis.com/token') throw new Error(`Unexpected call: ${url}`);
  const code = new URLSearchParams(String(init?.body)).get('code');
  return Response.json({ access_token: 'access', id_token: code, token_type: 'Bearer' });
};

/**
 * Fetch refuses some ports up to 10080, and Windows can hand one of those out for port 0.
 * So the test picks a high port, and another one when that is taken.
 */
async function listen(app: Awaited<ReturnType<typeof createApp>>) {
  for (;;) {
    try {
      return await app.listen(randomInt(20_000, 60_000), '127.0.0.1');
    } catch (error) {
      const { code } = error as NodeJS.ErrnoException;
      if (code !== 'EADDRINUSE' && code !== 'EACCES') throw error;
    }
  }
}

export async function testApp(options: { shareCva?: boolean } = {}) {
  const { client, queries, db } = await testDb();
  const env = {
    WEB_URL: WEB,
    AUTH_SECRET: 'test-secret-that-is-longer-than-32-characters',
    GOOGLE_CLIENT_ID: 'test-id',
    GOOGLE_CLIENT_SECRET: 'test-secret',
  };
  const auth = createAuth(db, env, fakeGoogle);
  await new MembersService(db, auth).setOwner(OWNER);
  const app = await createApp({ db, auth, webUrl: WEB, ...options }, { quiet: true });
  await listen(app);
  const base = await app.getUrl();

  const call = (method: string, path: string, body?: unknown, cookie = '', from = '192.0.2.1') =>
    fetch(`${base}${path}`, {
      method,
      redirect: 'manual',
      headers: {
        origin: WEB,
        'x-forwarded-for': `${from}, 127.0.0.1`,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(cookie ? { cookie } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const cookieOf = (response: Response) =>
    response.headers
      .getSetCookie()
      .map((c) => c.split(';')[0])
      .join('; ');
  const signIn = (email: string, password: string, from?: string) =>
    call('POST', '/api/auth/sign-in/email', { email, password }, '', from);
  const ownerCookie = cookieOf(await signIn(OWNER.email, OWNER.password));

  /** Goes to Google and comes back, like a browser. */
  const google = async (email: string, verified = true) => {
    const start = await call('POST', '/api/auth/sign-in/social', {
      provider: 'google',
      callbackURL: '/',
      errorCallbackURL: '/sign-in',
    });
    const { url } = (await start.json()) as { url: string };
    const state = new URL(url).searchParams.get('state') ?? '';
    const query = new URLSearchParams({ state, code: JSON.stringify({ email, verified }) });
    const back = await call(
      'GET',
      `/api/auth/callback/google?${query}`,
      undefined,
      cookieOf(start),
    );
    return { url: new URL(url), to: back.headers.get('location'), cookie: cookieOf(back) };
  };

  let joined = 0;
  /** Adds a person to the team and signs them in. */
  const join = async (email: string, role: Role, name = email) => {
    const password = 'a long password';
    // Everybody has their own address, so nobody uses up the tries of the others.
    const address = `203.0.113.${++joined}`;
    const invited = await call('POST', '/v1/invites', { email, role }, ownerCookie);
    const { token } = (await invited.json()) as { token: string };
    const accepted = await call('POST', '/v1/invites/accept', { token, name, password });
    const { id } = (await accepted.json()) as { id: string };
    return { id, name, cookie: cookieOf(await signIn(email, password, address)) };
  };

  return {
    db,
    queries,
    join,
    call,
    cookieOf,
    signIn,
    google,
    ownerCookie,
    close: async () => {
      await app.close();
      await client.close();
    },
  };
}

const SECTIONS = [
  'fragrance',
  'aroma',
  'flavor',
  'aftertaste',
  'acidity',
  'sweetness',
  'mouthfeel',
  'overall',
];
/** A sheet with the same rating everywhere. */
export const sheetOf = (rating: number, howMany = 8): Sheet => ({
  protocolId: 'cva-affective',
  protocolVersion: 1,
  ratings: Object.fromEntries(SECTIONS.slice(0, howMany).map((s) => [s, rating])),
  cups: Array.from({ length: 5 }, () => ({ mark: 'same', failed: [] })),
});
