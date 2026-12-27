import { describe, expect, it } from 'vitest';
import {
  development,
  NewCoffeeSchema,
  type Roast,
  RoastProblemSchema,
  RoastSchema,
  restHours,
  restOf,
  sayDeviations,
  weightLoss,
} from '../src/index.js';
import cases from './roast.json' with { type: 'json' };

const NOW = 1_800_000_000_000;
const ROAST: Roast = {
  greenGrams: 100,
  roastedGrams: 86,
  seconds: 570,
  firstCrack: 456,
  color: 63,
  problems: [],
  remarks: '',
};
const accepts = (part: Partial<Roast>) => RoastSchema.safeParse({ ...ROAST, ...part }).success;

it.each(cases.rests)('a rest of $rest ms is $state', ({ rest, state, hours }) => {
  expect(restOf(NOW - rest, NOW)).toBe(state);
  expect(restHours(NOW - rest, NOW)).toBe(hours);
});

describe('what is outside the standard', () => {
  it.each(cases.deviations)('$name', ({ color, problems, rest, says }) => {
    const roast = { color, problems: RoastProblemSchema.array().parse(problems) };
    const [roastedAt, cuppedAt] = rest === null ? [NOW, null] : [NOW - rest, NOW];
    expect(sayDeviations(roast, roastedAt, cuppedAt)).toBe(says);
  });
});

it('knows the weight loss and the time after the first crack', () => {
  expect(weightLoss(ROAST)).toBeCloseTo(0.14);
  expect(development(ROAST)).toBeCloseTo(0.2);
  expect(weightLoss({ ...ROAST, roastedGrams: null })).toBeNull();
});

it('refuses a roast that cannot be true', () => {
  expect(accepts({})).toBe(true);
  expect(accepts({ firstCrack: 600 })).toBe(false);
  expect(accepts({ seconds: null })).toBe(false);
  expect(accepts({ roastedGrams: 100 })).toBe(false);
  expect(accepts({ problems: ['burnt', 'burnt'] })).toBe(false);
});

it('still takes a lot from an older app, which knows no roasts', () => {
  expect(NewCoffeeSchema.parse({ lotId: 'l1' })).toEqual({ lotId: 'l1', roastId: null });
});
