import { existsSync } from 'node:fs';
import { z } from 'zod';

const blankIsMissing = (value: unknown) => (value === '' ? undefined : value);

const EnvSchema = z
  .object({
    API_HOST: z.string().min(1).default('127.0.0.1'),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    WEB_URL: z.url().default('http://localhost:3000'),
    DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\/\S+$/, 'must start with postgresql://'),
    AUTH_SECRET: z.string().min(32),
    /** The header in which the host writes the visitor's real address. */
    CLIENT_IP_HEADER: z.preprocess(blankIsMissing, z.string().toLowerCase().optional()),
    MIGRATE_ON_START: z.stringbool().default(false),
    /** Write "allowed" once the SCA agreed that buyers may see CVA scores. */
    CVA_SHARING: z.preprocess(blankIsMissing, z.string().optional()),
    GOOGLE_CLIENT_ID: z.preprocess(blankIsMissing, z.string().optional()),
    GOOGLE_CLIENT_SECRET: z.preprocess(blankIsMissing, z.string().optional()),
  })
  .refine((env) => !env.GOOGLE_CLIENT_ID === !env.GOOGLE_CLIENT_SECRET, {
    message: 'Google needs both the client ID and the client secret',
    path: ['GOOGLE_CLIENT_SECRET'],
  });

export type Env = z.infer<typeof EnvSchema>;

export function readEnv(): Env {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const result = EnvSchema.safeParse(process.env);
  if (result.success) return result.data;
  // Names the setting but never prints its value.
  for (const issue of result.error.issues)
    console.error(`${issue.path.join('.')}: ${issue.message}`);
  console.error('On this computer, run: bash scripts/setup-env.sh');
  console.error('Online, open Environment in the Render dashboard.');
  process.exit(1);
}
