import { coffeeClock, STANDARD_RECIPE, tableStep } from '@addis/contracts';
import { expect, it } from 'vitest';
import { guide, sayStep } from '../lib/clock-words';

const NOW = 10_000_000;
/** A table where the water went in this many seconds ago. Null for dry coffee. */
function clock(...ago: (number | null)[]) {
  const times = ago.map((seconds, i) => ({
    id: `c${i}`,
    code: ['390', '598', '417'][i] ?? '',
    pouredAt: seconds === null ? null : NOW - seconds * 1000,
  }));
  return {
    recipe: STANDARD_RECIPE,
    step: tableStep(STANDARD_RECIPE, times, NOW),
    coffees: times.map(({ id, code, pouredAt }) => ({
      id,
      code,
      ...coffeeClock(STANDARD_RECIPE, pouredAt, NOW),
    })),
  };
}

it('leads a table through a whole cupping', () => {
  const said = [
    clock(null, null),
    clock(20, null),
    clock(168, 100),
    clock(245, 200),
    clock(310, 302),
    clock(500, 490),
    clock(4000, 3990),
  ].map((table) => sayStep(table).big);
  expect(said).toEqual([
    'Smell the dry coffee',
    'Pour 598',
    '1:12',
    'Break 390',
    '2:50',
    'Taste 390 and 598',
    'The bowls are cold',
  ]);
});

it('stays short when many coffees are ready', () => {
  expect(sayStep(clock(600, 590, 580, 570)).big).toBe('Taste all coffees');
  expect(sayStep(clock(600, 590, 580, 570, 400)).big).toBe('Taste 4 coffees');
});

it('says when the next crust is due while the water still goes in', () => {
  expect(sayStep(clock(60, 20, null)).small).toBe('Break 390 in 3:00.');
});

it('tells a cupper about the coffee on the sheet, and about a crust that is due', () => {
  expect(guide(clock(200, 330), 'c0')).toBe('Break in 0:40');
  expect(guide(clock(200, 330), 'c1')).toBe('Taste in 2:30');
  expect(guide(clock(200, 250), 'c0')).toBe('Break 598 now');
  expect(guide(clock(250, 245), 'c0')).toBe('Break it now');
});
