import { expect, it } from 'vitest';
import { AcceptInviteSchema, NewInviteSchema } from '../src/index.js';

it('cleans the email of an invite', () => {
  expect(NewInviteSchema.parse({ email: '  Hanna@Lab.ET ', role: 'judge' }).email).toBe(
    'hanna@lab.et',
  );
});

it.each([
  ['an unknown role', { email: 'a@b.et', role: 'owner' }],
  ['a bad email', { email: 'a@b', role: 'judge' }],
  ['an extra field', { email: 'a@b.et', role: 'judge', id: '1' }],
])('refuses %s', (_name, invite) => {
  expect(NewInviteSchema.safeParse(invite).success).toBe(false);
});

it('refuses a short password', () => {
  const token = 'a'.repeat(43);
  expect(
    AcceptInviteSchema.safeParse({ token, name: 'Hanna', password: 'too short' }).success,
  ).toBe(false);
});
