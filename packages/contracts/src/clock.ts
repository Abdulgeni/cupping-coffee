import { z } from 'zod';

/**
 * How the bowls are made, and what to do at each minute. Every coffee has its own clock,
 * because the water reaches the last bowls of a table minutes after the first ones.
 * The phone app has the same rules in `lib/core/clock.dart`, and `test/clock.json` checks both.
 */

export const RecipeSchema = z.strictObject({
  /** What one bowl holds when it is full to the rim. */
  milliliters: z.number().int().min(100).max(400),
  /** Dry coffee for one bowl. */
  grams: z.number().min(4).max(30),
  celsius: z.number().int().min(80).max(100),
  /** Minutes from the water to breaking the crust. */
  breakAfter: z.number().int().min(3).max(5),
});
export type Recipe = z.infer<typeof RecipeSchema>;

/** The middle of what the SCA asks for: 8.25 g for 150 ml, 93 degrees, 3 to 5 minutes. */
export const STANDARD_RECIPE: Recipe = {
  milliliters: 150,
  grams: 8.25,
  celsius: 93,
  breakAfter: 4,
};

/** 8.25 g for 150 ml, for a bowl of any size, in steps of 0.05 g. */
export const gramsFor = (milliliters: number) => Math.round(milliliters * 0.055 * 20) / 20;

/** Milliseconds between the tap and the moment the server hears of it. */
export const PourSchema = z.strictObject({
  ago: z
    .number()
    .int()
    .min(0)
    .max(6 * 60 * 60_000),
});
export const PouredSchema = z.object({ pouredAt: z.iso.datetime() });
export type Pour = z.infer<typeof PourSchema>;

const MINUTE = 60_000;
/** Time to break the crust of the bowls of one coffee. */
const BREAKING = MINUTE;
/** The coffee is cool enough to taste about eight minutes after the water. */
const TASTE_AFTER = 8 * MINUTE;
const COLD_AFTER = 60 * MINUTE;

export type Stage = 'dry' | 'steeping' | 'breaking' | 'cooling' | 'tasting' | 'cold';
export type CoffeeClock = {
  stage: Stage;
  /** Milliseconds since the water. */
  elapsed: number;
  /** Milliseconds until the next stage. Zero when nothing follows. */
  left: number;
};

/** Where one coffee is. Both times are in milliseconds, on the clock of the server. */
export function coffeeClock(recipe: Recipe, pouredAt: number | null, now: number): CoffeeClock {
  if (pouredAt === null) return { stage: 'dry', elapsed: 0, left: 0 };
  const elapsed = Math.max(0, now - pouredAt);
  const breakAt = recipe.breakAfter * MINUTE;
  const steps: [Stage, number][] = [
    ['steeping', breakAt],
    ['breaking', breakAt + BREAKING],
    ['cooling', TASTE_AFTER],
    ['tasting', COLD_AFTER],
  ];
  const [stage, end] = steps.find(([, until]) => elapsed < until) ?? ['cold', elapsed];
  return { stage, elapsed, left: end - elapsed };
}

export type TableStep = {
  /** What the table does now, or waits for. */
  what: 'smell' | 'pour' | 'break' | 'waitToBreak' | 'waitToTaste' | 'taste' | 'cold';
  /** The coffees it is about, in the order of the table. */
  ids: string[];
  /** For a step that waits: milliseconds until it starts. */
  left: number;
};

/** The one thing that matters most at the table. Breaking comes first, because it cannot wait. */
export function tableStep(
  recipe: Recipe,
  coffees: readonly { id: string; pouredAt: number | null }[],
  now: number,
): TableStep {
  const clocks = coffees.map(({ id, pouredAt }) => ({ id, ...coffeeClock(recipe, pouredAt, now) }));
  const at = (stage: Stage) => clocks.filter((clock) => clock.stage === stage);
  const idsAt = (stage: Stage) => at(stage).map(({ id }) => id);
  const dry = idsAt('dry');
  const breaking = idsAt('breaking');
  if (breaking.length > 0) return { what: 'break', ids: breaking, left: 0 };
  if (dry.length === clocks.length) return { what: 'smell', ids: dry, left: 0 };
  if (dry.length > 0) return { what: 'pour', ids: dry.slice(0, 1), left: 0 };
  const first = (stage: Stage) => at(stage).toSorted((a, b) => a.left - b.left)[0];
  const steeping = first('steeping');
  if (steeping) return { what: 'waitToBreak', ids: [steeping.id], left: steeping.left };
  const tasting = idsAt('tasting');
  if (tasting.length > 0) return { what: 'taste', ids: tasting, left: 0 };
  const cooling = first('cooling');
  if (cooling) return { what: 'waitToTaste', ids: [cooling.id], left: cooling.left };
  return { what: 'cold', ids: idsAt('cold'), left: 0 };
}

/** 4:07. A time that still runs down is rounded up, so 0:00 means that it is over. */
export function minutes(milliseconds: number, isLeft = false): string {
  const seconds = (isLeft ? Math.ceil : Math.floor)(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export const describeRecipe = ({ grams, milliliters, celsius }: Recipe) =>
  `${grams} g of coffee for ${milliliters} ml of water at ${celsius} \u00b0C`;
