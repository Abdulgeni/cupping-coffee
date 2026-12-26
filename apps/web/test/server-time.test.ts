import { beforeEach, expect, it, vi } from 'vitest';

let time: typeof import('../lib/server-time');
const HERE = Date.UTC(2026, 11, 26, 9, 0, 0);
const dateAt = (difference: number) => new Date(HERE + difference).toUTCString();
beforeEach(async () => {
  vi.resetModules();
  time = await import('../lib/server-time');
});
const difference = () => time.toServerTime(0);

it('follows the server when this device is minutes behind', () => {
  time.learnTime(dateAt(180_000), HERE, HERE + 200);
  expect(Math.abs(difference() - 180_000)).toBeLessThan(1000);
});

it('does not jump for the noise of the network', () => {
  time.learnTime(dateAt(0), HERE, HERE + 900);
  expect(difference()).toBe(0);
  time.learnTime(dateAt(180_000), HERE, HERE + 100);
  const before = difference();
  time.learnTime(dateAt(181_000), HERE, HERE + 100);
  expect(difference()).toBe(before);
});

it('learns nothing from a slow answer or one without a time', () => {
  time.learnTime(dateAt(180_000), HERE, HERE + 9000);
  time.learnTime(null, HERE, HERE + 100);
  expect(difference()).toBe(0);
});
