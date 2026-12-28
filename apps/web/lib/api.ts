import 'server-only';
import {
  type Agreement,
  AgreementSchema,
  type Comparison,
  ComparisonSchema,
  GuestTableSchema,
  type Home,
  HomeSchema,
  type InvitePage,
  InvitePageSchema,
  type LoginOptions,
  LoginOptionsSchema,
  type LotDetail,
  LotDetailSchema,
  type LotPage,
  LotPageSchema,
  type Member,
  type MemberPage,
  MemberPageSchema,
  MemberSchema,
  type OwnForm,
  OwnFormsSchema,
  type SessionDetail,
  SessionDetailSchema,
  type SessionPage,
  SessionPageSchema,
  type SessionResults,
  SessionResultsSchema,
  type ShareState,
  ShareStateSchema,
} from '@addis/contracts';
import { type Protocol, ProtocolPageSchema, ProtocolSchema } from '@addis/protocols';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';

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

/** The frame and the page both ask who this is, and the API hears it once. */
export const currentMember = cache(async (): Promise<Member | null> => {
  const response = await get('/v1/me');
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(`The API answered ${response.status} for /v1/me`);
  return MemberSchema.parse(await response.json());
});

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
export const getAgreement = (): Promise<Agreement> => read('/v1/agreement', AgreementSchema);
export const listProtocols = async (): Promise<Protocol[]> =>
  (await read('/v1/protocols?limit=50', ProtocolPageSchema)).items;

async function find<T>(path: string, schema: { parse: (data: unknown) => T }): Promise<T | null> {
  const response = await get(path);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`The API answered ${response.status} for ${path}`);
  return schema.parse(await response.json());
}

export const listOwnForms = async (): Promise<OwnForm[]> =>
  (await read('/v1/forms', OwnFormsSchema)).forms;

export const getProtocol = (id: string): Promise<Protocol | null> =>
  find(`/v1/protocols/${encodeURIComponent(id)}`, ProtocolSchema);
export const getSession = (id: string): Promise<SessionDetail | null> =>
  find(`/v1/sessions/${encodeURIComponent(id)}`, SessionDetailSchema);
export const getResults = (id: string): Promise<SessionResults> =>
  read(`/v1/sessions/${encodeURIComponent(id)}/results`, SessionResultsSchema);
export const getShare = (id: string, coffeeId: string): Promise<ShareState> =>
  read(
    `/v1/sessions/${encodeURIComponent(id)}/coffees/${encodeURIComponent(coffeeId)}/share`,
    ShareStateSchema,
  );
export const getLot = (id: string): Promise<LotDetail | null> =>
  find(`/v1/lots/${encodeURIComponent(id)}`, LotDetailSchema);
export const listLots = (query: Record<string, string>): Promise<LotPage> =>
  read(`/v1/lots?${new URLSearchParams(query)}`, LotPageSchema);
export const listSessions = (query: Record<string, string>): Promise<SessionPage> =>
  read(`/v1/sessions?${new URLSearchParams(query)}`, SessionPageSchema);
/** The table of the guest who is looking, from the cookie of their link. */
export const getGuestTable = async (): Promise<string | null> => {
  const member = await currentMember();
  if (!member?.isGuest) return null;
  const response = await get('/v1/guest');
  if (!response.ok) return null;
  return GuestTableSchema.parse(await response.json()).sessionId;
};
export const getHome = (): Promise<Home> => read('/v1/home', HomeSchema);
/** Null when one of the lots is gone. */
export const compareLots = (ids: string[]): Promise<Comparison | null> =>
  find(`/v1/lots/compare?${new URLSearchParams({ ids: ids.join(',') })}`, ComparisonSchema);
