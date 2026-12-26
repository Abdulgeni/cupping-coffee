import { expect, it } from 'vitest';
import {
  AcceptInviteSchema,
  altitudeName,
  gradeName,
  harvestName,
  NewInviteSchema,
} from '../src/index.js';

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

it('says the harvest, the altitude and the grade as buyers know them', () => {
  expect([harvestName(2026), harvestName(2099)]).toEqual(['2026/27', '2099/00']);
  expect(altitudeName(1950, 2200)).toBe('1,950 to 2,200 m');
  expect([altitudeName(1950, null), altitudeName(1950, 1950)]).toEqual(['1,950 m', '1,950 m']);
  expect([gradeName('1'), gradeName('UG')]).toEqual(['Grade 1', 'Under grade']);
});
