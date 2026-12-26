import { z } from 'zod';

/**
 * Grading the green beans, before anybody roasts them. The defects and what makes one full
 * defect come from the SCA form for arabica, for a sample of 350 g. The phone app has the same
 * rules in `lib/core/green.dart`, and `test/green.json` checks both.
 */

export const SAMPLE_GRAMS = 350;
/** More full defects of category 2 than this, or any of category 1, is over the limit. */
export const MOST_CATEGORY_2 = 5;

/** In the order of the SCA. A bean with two defects counts once, for the one that is worse. */
export const DEFECTS = [
  { id: 'fullBlack', name: 'Full black', category: 1, perFull: 1 },
  { id: 'fullSour', name: 'Full sour', category: 1, perFull: 1 },
  { id: 'driedCherry', name: 'Dried cherry', category: 1, perFull: 1 },
  { id: 'fungus', name: 'Fungus damage', category: 1, perFull: 1 },
  { id: 'foreign', name: 'Foreign matter', category: 1, perFull: 1 },
  { id: 'severeInsect', name: 'Severe insect damage', category: 1, perFull: 5 },
  { id: 'partialBlack', name: 'Partial black', category: 2, perFull: 3 },
  { id: 'partialSour', name: 'Partial sour', category: 2, perFull: 3 },
  { id: 'parchment', name: 'Parchment', category: 2, perFull: 5 },
  { id: 'floater', name: 'Floater', category: 2, perFull: 5 },
  { id: 'immature', name: 'Immature', category: 2, perFull: 5 },
  { id: 'withered', name: 'Withered', category: 2, perFull: 5 },
  { id: 'shell', name: 'Shell', category: 2, perFull: 5 },
  { id: 'broken', name: 'Broken, chipped or cut', category: 2, perFull: 5 },
  { id: 'husk', name: 'Hull or husk', category: 2, perFull: 5 },
  { id: 'slightInsect', name: 'Slight insect damage', category: 2, perFull: 10 },
] as const;
export type DefectId = (typeof DEFECTS)[number]['id'];

/** From the largest hole to the smallest. Beans that fall through all of them are `below`. */
export const SCREENS = ['20', '19', '18', '17', '16', '15', '14', 'below'] as const;
export type Screen = (typeof SCREENS)[number];

export const COLORS = [
  { id: 'blueGreen', name: 'Blue-green', isGood: true },
  { id: 'bluishGreen', name: 'Bluish-green', isGood: true },
  { id: 'green', name: 'Green', isGood: true },
  { id: 'greenish', name: 'Greenish', isGood: false },
  { id: 'yellowGreen', name: 'Yellow-green', isGood: false },
  { id: 'paleYellow', name: 'Pale yellow', isGood: false },
  { id: 'yellowish', name: 'Yellowish', isGood: false },
  { id: 'brownish', name: 'Brownish', isGood: false },
] as const;
export type GreenColor = (typeof COLORS)[number]['id'];

const idsOf = <T extends string>(items: readonly { id: T }[]) =>
  items.map((item) => item.id) as [T, ...T[]];
const sum = (values: (number | undefined)[]) =>
  values.reduce<number>((total, value) => total + (value ?? 0), 0);

/** A few grams stay in the screens or on the table. */
const LOST_GRAMS = 5;
export const isWholeSample = (grams: number) => Math.abs(grams - SAMPLE_GRAMS) <= LOST_GRAMS;

export const GreenSchema = z.strictObject({
  /** The beans that were counted. A defect that nobody found is left out. */
  defects: z.partialRecord(z.enum(idsOf(DEFECTS)), z.number().int().min(1).max(3000)),
  /** The grams that stayed on each screen. Empty when nobody sieved the sample. */
  screens: z.partialRecord(z.enum(SCREENS), z.number().positive().max(400)).refine((screens) => {
    const grams = Object.values(screens);
    return grams.length === 0 || isWholeSample(sum(grams));
  }, 'The screens do not add up to the sample'),
  /** Percent of water in the beans. */
  moisture: z.number().min(0).max(40).nullable(),
  waterActivity: z.number().min(0).max(1).nullable(),
  color: z.enum(idsOf(COLORS)).nullable(),
  /** True when the beans smell only of coffee. Null when nobody smelled them. */
  isOdorClean: z.boolean().nullable(),
  remarks: z.string().trim().max(300),
});
export type Green = z.infer<typeof GreenSchema>;

export const NewGradingSchema = z.strictObject({
  /** Chosen by the sender. Sending it again after a lost answer makes no second grading. */
  id: z.uuid(),
  /** Milliseconds since it was graded, for a phone that had no internet. */
  ago: z
    .number()
    .int()
    .min(0)
    .max(90 * 24 * 60 * 60_000),
  green: GreenSchema,
});
export type NewGrading = z.infer<typeof NewGradingSchema>;

/** A grading is never changed. A corrected one is a new one, and the newest counts. */
export const GradingSchema = z.object({
  id: z.string(),
  gradedAt: z.iso.datetime(),
  /** Null when the account was removed. */
  gradedBy: z.string().nullable(),
  green: GreenSchema,
});
export type Grading = z.infer<typeof GradingSchema>;

export type Reason = 'category1' | 'category2' | 'color' | 'odor' | 'waterActivity';
export type Verdict = {
  /** Full defects. */
  category1: number;
  category2: number;
  /** What is over the limits of the SCA. Things that nobody measured are not in it. */
  reasons: Reason[];
};

/** Full defects are whole numbers for each kind, and are never rounded up. */
export const fullDefects = (perFull: number, beans = 0) => Math.floor(beans / perFull);

export function judgeGreen(green: Omit<Green, 'remarks' | 'screens' | 'moisture'>): Verdict {
  const count = (category: 1 | 2) =>
    sum(
      DEFECTS.filter((defect) => defect.category === category).map(({ id, perFull }) =>
        fullDefects(perFull, green.defects[id]),
      ),
    );
  const category1 = count(1);
  const category2 = count(2);
  const reasons: Reason[] = [];
  if (category1 > 0) reasons.push('category1');
  if (category2 > MOST_CATEGORY_2) reasons.push('category2');
  if (COLORS.some(({ id, isGood }) => id === green.color && !isGood)) reasons.push('color');
  if (green.isOdorClean === false) reasons.push('odor');
  if (green.waterActivity !== null && green.waterActivity >= 0.7) reasons.push('waterActivity');
  return { category1, category2, reasons };
}

/** What the International Coffee Organization asks of coffee for export, in percent. */
const MOISTURE = { low: 8, high: 12.5 };
export const moistureProblem = (moisture: number | null): 'dry' | 'wet' | null =>
  moisture === null
    ? null
    : moisture > MOISTURE.high
      ? 'wet'
      : moisture < MOISTURE.low
        ? 'dry'
        : null;

export type SieveRow = { screen: Screen; grams: number; share: number };
export function sieve(screens: Green['screens']): SieveRow[] {
  const total = sum(Object.values(screens));
  if (total === 0) return [];
  return SCREENS.map((screen) => {
    const grams = screens[screen] ?? 0;
    return { screen, grams, share: grams / total };
  });
}

/** The largest screen that keeps at least 95% of the beans. Null when they are too mixed. */
export function evenScreen(screens: Green['screens']): Screen | null {
  let share = 0;
  for (const row of sieve(screens)) {
    share += row.share;
    if (row.screen !== 'below' && share >= 0.95 - 1e-9) return row.screen;
  }
  return null;
}
