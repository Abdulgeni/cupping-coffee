import { EmailSchema, NameSchema, PasswordSchema } from '@addis/contracts';
import { z } from 'zod';
import { createAuth } from '../auth/auth.js';
import { connect } from '../db/client.js';
import { readEnv } from '../env.js';
import { MembersService } from '../members/members.service.js';

const input = z
  .object({ name: NameSchema, email: EmailSchema, password: PasswordSchema })
  .safeParse({
    name: process.env.OWNER_NAME,
    email: process.env.OWNER_EMAIL,
    password: process.env.OWNER_PASSWORD,
  });
if (!input.success) {
  console.error('Nothing was saved. Check the name, the email, and use 10 or more characters');
  console.error('for the password. Wrong:', input.error.issues.map((i) => i.path[0]).join(', '));
  process.exit(1);
}

const env = readEnv();
const { db, close } = connect(env.DATABASE_URL);
try {
  const result = await new MembersService(db, createAuth(db, env)).setOwner(input.data);
  if (result === 'taken') {
    console.error('There is already an admin with a different email. Ask them for an invite.');
    process.exitCode = 1;
  } else {
    console.log(result === 'created' ? 'OWNER CREATED' : 'OWNER PASSWORD CHANGED');
  }
} catch (error) {
  const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
  console.error('Nothing was saved:', cause instanceof Error ? cause.message : cause);
  process.exitCode = 1;
} finally {
  await close();
}
