import { describe, expect, it } from 'vitest';
import {
  coffeeClock,
  gramsFor,
  minutes,
  NewSessionSchema,
  RecipeSchema,
  STANDARD_RECIPE,
  tableStep,
} from '../src/index.js';
import cases from './clock.json' with { type: 'json' };

const NOW = 1_800_000_000_000;
const at = (poured: number | null) => (poured === null ? null : NOW + poured);

describe('the clock of one coffee', () => {
  it.each(cases.coffees)('is $stage, poured at $poured', ({ poured, stage, left }) => {
    expect(coffeeClock(cases.recipe, at(poured), NOW)).toMatchObject({ stage, left });
  });

  it('follows the minutes of the recipe', () => {
    const recipe = { ...STANDARD_RECIPE, breakAfter: 3 };
    expect(coffeeClock(recipe, NOW - 185_000, NOW).stage).toBe('breaking');
  });
});

describe('what the table does next', () => {
  it.each(cases.tables)('$name', ({ poured, what, ids, left }) => {
    const coffees = poured.map((time, id) => ({ id: String(id), pouredAt: at(time) }));
    expect(tableStep(cases.recipe, coffees, NOW)).toEqual({ what, ids, left });
  });
});

describe('the recipe', () => {
  it('keeps the same strength in every bowl', () => {
    expect([150, 200, 225, 240].map(gramsFor)).toEqual([8.25, 11, 12.4, 13.2]);
  });

  it('is the standard one when an older app sends none', () => {
    const table = {
      name: 'Table',
      protocolId: 'cva-affective',
      coffees: [{ lotId: 'l1' }],
      cupperIds: ['u1'],
    };
    expect(NewSessionSchema.parse(table).recipe).toEqual(STANDARD_RECIPE);
  });

  it('refuses water that is too cold and a crust that waits too long', () => {
    expect(RecipeSchema.safeParse({ ...STANDARD_RECIPE, celsius: 60 }).success).toBe(false);
    expect(RecipeSchema.safeParse({ ...STANDARD_RECIPE, breakAfter: 9 }).success).toBe(false);
  });
});

it('writes a time that runs down so that zero means over', () => {
  expect([minutes(247_900), minutes(1, true), minutes(0, true)]).toEqual(['4:07', '0:01', '0:00']);
});
