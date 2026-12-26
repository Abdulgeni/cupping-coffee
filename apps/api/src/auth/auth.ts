import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { APIError, betterAuth } from 'better-auth';
import { and, eq, gt, isNotNull, isNull } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import * as schema from '../db/schema.js';
import type { Env } from '../env.js';
import { limitGuesses } from './guess-limit.js';

type AuthEnv = Pick<
  Env,
  'WEB_URL' | 'AUTH_SECRET' | 'CLIENT_IP_HEADER' | 'GOOGLE_CLIENT_ID' | 'GOOGLE_CLIENT_SECRET'
>;
type Google = NonNullable<
  NonNullable<Parameters<typeof betterAuth>[0]['socialProviders']>['google']
>;

export type Auth = ReturnType<typeof createAuth>;

/** @param testGoogle replaces the calls to Google in tests. */
export function createAuth(db: Db, env: AuthEnv, testGoogle: Partial<Google> = {}) {
  const openInvite = (email: string) =>
    and(
      eq(schema.invite.email, email.toLowerCase()),
      isNull(schema.invite.acceptedAt),
      gt(schema.invite.expiresAt, new Date()),
    );

  return betterAuth({
    appName: 'Addis Exporter',
    baseURL: env.WEB_URL,
    basePath: '/api/auth',
    secret: env.AUTH_SECRET,
    database: drizzleAdapter(db, { provider: 'pg', schema }),
    // Not required here, because the invite sets it below. The database still refuses no role.
    user: {
      additionalFields: {
        role: { type: 'string', required: false, input: false },
        leftAt: { type: 'date', required: false, input: false },
      },
    },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 10,
      maxPasswordLength: 128,
    },
    socialProviders:
      env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
        ? {
            google: {
              clientId: env.GOOGLE_CLIENT_ID,
              clientSecret: env.GOOGLE_CLIENT_SECRET,
              prompt: 'select_account',
              ...testGoogle,
            },
          }
        : {},
    // The same person can use a password and Google, because Google proves the email.
    account: { accountLinking: { enabled: true }, encryptOAuthTokens: true },
    session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
    rateLimit: {
      enabled: true,
      storage: 'database',
      customRules: {
        '/sign-in/email': { window: 60, max: 10 },
        '/sign-in/social': { window: 60, max: 20 },
      },
    },
    hooks: { before: limitGuesses(db) },
    advanced: {
      cookiePrefix: 'addis',
      // Only the website on this computer can reach the API, so its address chain is read.
      // Without this, one person's wrong passwords would lock out the whole lab.
      // Online, visitors can add to that chain, but not to the header that the host writes.
      ipAddress: env.CLIENT_IP_HEADER
        ? { ipAddressHeaders: [env.CLIENT_IP_HEADER] }
        : { trustedProxies: ['127.0.0.1', '::1'] },
    },
    onAPIError: { errorURL: `${env.WEB_URL}/sign-in` },
    telemetry: { enabled: false },
    databaseHooks: {
      user: {
        create: {
          // Google is the only path that gets here. No open invite means no account.
          before: async (user) => {
            const [found] = await db.select().from(schema.invite).where(openInvite(user.email));
            if (!found || !user.emailVerified) {
              throw new APIError('FORBIDDEN', { code: 'not_invited', message: 'Not invited' });
            }
            return { data: { ...user, role: found.role } };
          },
          after: async (user) => {
            await db
              .update(schema.invite)
              .set({ acceptedAt: new Date() })
              .where(openInvite(user.email));
          },
        },
      },
      session: {
        create: {
          // Every login ends here, so this is what keeps people out who left the team.
          before: async ({ userId }) => {
            await db.transaction(async (tx) => {
              const [gone] = await tx
                .select({ email: schema.user.email })
                .from(schema.user)
                .where(and(eq(schema.user.id, userId), isNotNull(schema.user.leftAt)));
              if (!gone) return;
              const [invited] = await tx
                .update(schema.invite)
                .set({ acceptedAt: new Date() })
                .where(openInvite(gone.email))
                .returning({ role: schema.invite.role });
              if (!invited) {
                throw new APIError('FORBIDDEN', { code: 'not_invited', message: 'Not invited' });
              }
              await tx
                .update(schema.user)
                .set({ leftAt: null, role: invited.role })
                .where(eq(schema.user.id, userId));
            });
          },
        },
      },
    },
  });
}
