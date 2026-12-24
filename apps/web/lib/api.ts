import 'server-only';
import {
  type InvitePage,
  InvitePageSchema,
  type LoginOptions,
  LoginOptionsSchema,
  type Member,
  type MemberPage,
  MemberPageSchema,
  MemberSchema,
} from '@addis/contracts';
import { type Protocol, ProtocolPageSchema, ProtocolSchema } from '@addis/protocols';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

const apiUrl = process.env.API_URL ?? 'http://127.0.0.1:4000';

/** Asks the API as the person who is looking at the page. */
async function get(path: string) {
  const cookie = (await headers()).get('cookie');
  return fetch(`${apiUrl}${path}`, {
    cache: 'no-store',
    headers: cookie ? { cookie } : {},
    signal: AbortSignal.timeout(20_000),
  });
}

async function read<T>(path: string, schema: { parse: (data: unknown) => T }): Promise<T> {
  const response = await get(path);
  if (!response.ok) throw new Error(`The API answered ${response.status} for ${path}`);
  return schema.parse(await response.json());
}

export async function currentMember(): Promise<Member | null> {
  const response = await get('/v1/me');
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(`The API answered ${response.status} for /v1/me`);
  return MemberSchema.parse(await response.json());
}

/** Sends people to the sign-in page, and back to this page afterwards. */
export async function requireMember(here: string): Promise<Member> {
  const member = await currentMember();
  if (!member) redirect(`/sign-in?next=${encodeURIComponent(here)}`);
  return member;
}

export const loginOptions = (): Promise<LoginOptions> =>
  read('/v1/login-options', LoginOptionsSchema);
export const listMembers = (): Promise<MemberPage> =>
  read('/v1/members?limit=100', MemberPageSchema);
export const listInvites = (): Promise<InvitePage> =>
  read('/v1/invites?limit=100', InvitePageSchema);
export const listProtocols = async (): Promise<Protocol[]> =>
  (await read('/v1/protocols?limit=50', ProtocolPageSchema)).items;

export async function getProtocol(id: string): Promise<Protocol | null> {
  const path = `/v1/protocols/${encodeURIComponent(id)}`;
  const response = await get(path);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`The API answered ${response.status} for ${path}`);
  return ProtocolSchema.parse(await response.json());
}
