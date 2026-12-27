import { z } from 'zod';

/**
 * Roasting a sample for the table. The limits come from SCA standard 102-2024: 63 on the
 * Agtron Gourmet scale for ground coffee, a rest of 8 to 24 hours, and no batch that is
 * underdeveloped, burnt or baked. The phone app has the same rules in `lib/core/roast.dart`,
 * and `test/roast.json` checks both.
 */

export const ROAST_COLOR = 63;
/** The standard gives no tolerance. This is the one of the SCA protocol before it. */
export const COLOR_TOLERANCE = 1;
const HOUR = 60 * 60_000;
export const REST = { from: 8 * HOUR, until: 24 * HOUR };

export const RoastProblemSchema = z.enum(['underdeveloped', 'burnt', 'baked']);
export type RoastProblem = z.infer<typeof RoastProblemSchema>;

export const RoastSchema = z
  .strictObject({
    /** Grams that went into the roaster, and that came out. */
    greenGrams: z.number().min(10).max(5000).nullable(),
    roastedGrams: z.number().min(5).max(5000).nullable(),
    /** From putting the beans in to letting them out. */
    seconds: z.number().int().min(60).max(3600).nullable(),
    /** Seconds from the start to the first crack. */
    firstCrack: z.number().int().min(30).max(3600).nullable(),
    /** Agtron Gourmet, of ground coffee. It is measured later than the rest. */
    color: z.number().min(10).max(120).nullable(),
    problems: z
      .array(RoastProblemSchema)
      .max(3)
      .refine((problems) => new Set(problems).size === problems.length, 'The same problem twice'),
    remarks: z.string().trim().max(300),
  })
  .refine((roast) => roast.firstCrack === null || roast.firstCrack < (roast.seconds ?? 0), {
    path: ['firstCrack'],
    message: 'The first crack comes before the end',
  })
  .refine((roast) => roast.roastedGrams === null || roast.roastedGrams < (roast.greenGrams ?? 0), {
    path: ['roastedGrams'],
    message: 'Roasted beans are lighter than green ones',
  });
export type Roast = z.infer<typeof RoastSchema>;

export const SaveRoastSchema = z.strictObject({
  /** Milliseconds since the beans came out. */
  ago: z
    .number()
    .int()
    .min(0)
    .max(90 * 24 * HOUR),
  roast: RoastSchema,
});
export type SaveRoast = z.infer<typeof SaveRoastSchema>;

export const SampleRoastSchema = z.object({
  id: z.string(),
  /** When the beans came out. */
  roastedAt: z.iso.datetime(),
  /** Null when the account was removed. */
  roastedBy: z.string().nullable(),
  roast: RoastSchema,
});
export type SampleRoast = z.infer<typeof SampleRoastSchema>;

export type RestState = 'fresh' | 'ready' | 'old';
export function restOf(roastedAt: number, at: number): RestState {
  const rest = at - roastedAt;
  return rest < REST.from ? 'fresh' : rest <= REST.until ? 'ready' : 'old';
}

/** Whole hours, rounded down. */
export const restHours = (roastedAt: number, at: number) =>
  Math.max(0, Math.floor((at - roastedAt) / HOUR));

export type Deviation = 'color' | 'problems' | 'rest';
export const isColorOff = (color: number) => Math.abs(color - ROAST_COLOR) > COLOR_TOLERANCE;

/**
 * Where a sample is outside the standard. The SCA asks to report it to everyone.
 * The rest is only judged when it is known when the water went in.
 */
export function deviationsOf(
  { color, problems }: Pick<Roast, 'color' | 'problems'>,
  roastedAt: number,
  cuppedAt: number | null,
): Deviation[] {
  const found: Deviation[] = [];
  if (problems.length > 0) found.push('problems');
  if (color !== null && isColorOff(color)) found.push('color');
  if (cuppedAt !== null && restOf(roastedAt, cuppedAt) !== 'ready') found.push('rest');
  return found;
}

/** The part of the weight that was lost, from 0 to 1. */
export const weightLoss = ({ greenGrams, roastedGrams }: Roast) =>
  greenGrams === null || roastedGrams === null ? null : 1 - roastedGrams / greenGrams;

/** The part of the time that came after the first crack, from 0 to 1. */
export const development = ({ seconds, firstCrack }: Roast) =>
  seconds === null || firstCrack === null ? null : 1 - firstCrack / seconds;

const PROBLEMS: Record<RoastProblem, string> = {
  underdeveloped: 'underdeveloped',
  burnt: 'burnt',
  baked: 'baked',
};
const list = (words: string[]) =>
  words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : (words[0] ?? '');
export const problemNames = (problems: readonly RoastProblem[]) =>
  list(problems.map((problem) => PROBLEMS[problem]));

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** One sentence for the results and the report. Empty when the sample keeps to the standard. */
export function sayDeviations(
  roast: Pick<Roast, 'color' | 'problems'>,
  roastedAt: number,
  cuppedAt: number | null,
): string {
  const words: Record<Deviation, string> = {
    problems: `the roast was ${problemNames(roast.problems)}`,
    color: `the color was ${roast.color}, not ${ROAST_COLOR}`,
    rest: `it rested ${plural(restHours(roastedAt, cuppedAt ?? roastedAt), 'hour')}, not 8 to 24`,
  };
  const parts = deviationsOf(roast, roastedAt, cuppedAt).map((deviation) => words[deviation]);
  return parts.length === 0 ? '' : `Outside the SCA standard: ${parts.join('; ')}.`;
}
