import { expect, it } from 'vitest';
import { fromLabTime, toLabTime } from '../lib/lab-time';

it('reads and shows a date by the clock in Addis Ababa', () => {
  expect(fromLabTime('2027-01-04T09:00')).toBe('2027-01-04T06:00:00.000Z');
  // Some browsers add the seconds.
  expect(fromLabTime('2027-01-04T09:00:00')).toBe('2027-01-04T06:00:00.000Z');
  expect(fromLabTime('2027-01-01T01:30')).toBe('2026-12-31T22:30:00.000Z');
  expect(fromLabTime('')).toBeNull();
  expect(toLabTime('2026-12-31T22:30:00.000Z')).toBe('2027-01-01T01:30');
});
