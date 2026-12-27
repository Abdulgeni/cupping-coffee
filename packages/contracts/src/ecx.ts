import { z } from 'zod';
import { type Green, SAMPLE_GRAMS } from './green.js';
import type { Process } from './sessions.js';

/**
 * The grade that the Ethiopia Commodity Exchange would give, calculated here. The points come
 * from its "Coffee Contracts" of September 2015: 40 for the raw beans and 60 for the cup. It
 * is not an official grade. The phone app has the same rules in `lib/core/ecx.dart`, and
 * `test/ecx.json` checks both.
 */

/** The export grades of Ethiopia. UG means under grade. */
export const GradeSchema = z.enum(['1', '2', '3', '4', '5', 'UG']);
export type Grade = z.infer<typeof GradeSchema>;

export const ECX_KINDS = ['washed', 'unwashed'] as const;
export type EcxKind = (typeof ECX_KINDS)[number];

/** The parts that somebody judges with a word. The best word comes first. */
export const ECX_STEPS = {
  shape: [
    { id: 'veryGood', name: 'Very good', points: 5 },
    { id: 'good', name: 'Good', points: 4 },
    { id: 'fairlyGood', name: 'Fairly good', points: 3 },
    { id: 'average', name: 'Average', points: 2 },
    { id: 'small', name: 'Small', points: 1 },
  ],
  color: [
    { id: 'bluish', name: 'Bluish', points: 5 },
    { id: 'grayish', name: 'Grayish', points: 4 },
    { id: 'greenish', name: 'Greenish', points: 3 },
    { id: 'coated', name: 'Coated', points: 2 },
    { id: 'faded', name: 'Faded', points: 1 },
  ],
  odor: [
    { id: 'clean', name: 'Clean', points: 10 },
    { id: 'fairlyClean', name: 'Fairly clean', points: 8 },
    { id: 'trace', name: 'Trace', points: 6 },
    { id: 'light', name: 'Light', points: 4 },
    { id: 'moderate', name: 'Moderate', points: 2 },
    { id: 'strong', name: 'Strong', points: 1 },
  ],
  cleanness: [
    { id: 'clean', name: 'Clean', points: 15 },
    { id: 'fairlyClean', name: 'Fairly clean', points: 12 },
    { id: 'one', name: '1 bad cup', points: 9 },
    { id: 'two', name: '2 bad cups', points: 6 },
    { id: 'three', name: '3 bad cups', points: 3 },
    { id: 'more', name: 'More than 3', points: 1 },
  ],
  acidity: [
    { id: 'pointed', name: 'Pointed', points: 15 },
    { id: 'mediumPointed', name: 'Medium pointed', points: 12 },
    { id: 'medium', name: 'Medium', points: 9 },
    { id: 'light', name: 'Light', points: 6 },
    { id: 'lacking', name: 'Lacking', points: 3 },
    { id: 'none', name: 'Not detected', points: 1 },
  ],
  body: [
    { id: 'full', name: 'Full', points: 15 },
    { id: 'mediumFull', name: 'Medium full', points: 12 },
    { id: 'medium', name: 'Medium', points: 9 },
    { id: 'light', name: 'Light', points: 6 },
    { id: 'thin', name: 'Thin', points: 3 },
    { id: 'none', name: 'Not detected', points: 1 },
  ],
  flavor: [
    { id: 'good', name: 'Good', points: 15 },
    { id: 'fairlyGood', name: 'Fairly good', points: 12 },
    { id: 'average', name: 'Average', points: 9 },
    { id: 'fair', name: 'Fair', points: 6 },
    { id: 'commonish', name: 'Commonish', points: 3 },
    { id: 'none', name: 'Not detected', points: 1 },
  ],
} as const;
export type EcxChoice = keyof typeof ECX_STEPS;

/** The most that still earns the points beside it. Everything above earns one point. */
type Bands = readonly (readonly [most: number, points: number])[];
const PRIMARY: Record<EcxKind, Bands> = {
  washed: [
    [1, 10],
    [5, 8],
    [10, 6],
    [15, 4],
    [20, 2],
  ],
  unwashed: [
    [5, 15],
    [10, 12],
    [15, 9],
    [20, 6],
    [25, 3],
  ],
};
const SECONDARY: Record<EcxKind, Bands> = {
  washed: [
    [5, 10],
    [8, 8],
    [10, 6],
    [12, 4],
    [14, 2],
  ],
  unwashed: [
    [5, 15],
    [10, 12],
    [15, 9],
    [20, 6],
    [25, 3],
  ],
};
const inBands = (bands: Bands, value: number) => bands.find(([most]) => value <= most)?.[1] ?? 1;

export const ECX_PARTS = {
  primary: 'Primary defects',
  secondary: 'Secondary defects',
  shape: 'Shape and make',
  color: 'Color',
  odor: 'Smell',
  cleanness: 'Clean cup',
  acidity: 'Acidity',
  body: 'Body',
  flavor: 'Flavor',
} as const;
export type EcxPart = keyof typeof ECX_PARTS;

const RAW: Record<EcxKind, readonly EcxPart[]> = {
  washed: ['primary', 'secondary', 'shape', 'color', 'odor'],
  unwashed: ['primary', 'secondary', 'odor'],
};
const CUP: readonly EcxPart[] = ['cleanness', 'acidity', 'body', 'flavor'];
export const RAW_POINTS = 40;
export const CUP_POINTS = 60;

/** The most points that a part can earn. */
export const mostOf = (kind: EcxKind, part: EcxPart): number =>
  part === 'primary' || part === 'secondary'
    ? kind === 'washed'
      ? 10
      : 15
    : ECX_STEPS[part][0].points;

const stepOf = <T extends EcxChoice>(part: T) =>
  z.enum(
    ECX_STEPS[part].map((step) => step.id) as [
      (typeof ECX_STEPS)[T][number]['id'],
      ...(typeof ECX_STEPS)[T][number]['id'][],
    ],
  );

/** Everything can be null, because the raw beans are often judged a day before the cup. */
export const EcxSheetSchema = z
  .strictObject({
    kind: z.enum(ECX_KINDS),
    /** Beans with a primary defect in the sample of 350 g. */
    primary: z.number().int().min(0).max(3000).nullable(),
    /** The weight of the beans with a secondary defect. */
    secondaryGrams: z.number().min(0).max(SAMPLE_GRAMS).nullable(),
    shape: stepOf('shape').nullable(),
    color: stepOf('color').nullable(),
    odor: stepOf('odor').nullable(),
    cleanness: stepOf('cleanness').nullable(),
    acidity: stepOf('acidity').nullable(),
    body: stepOf('body').nullable(),
    flavor: stepOf('flavor').nullable(),
    /** Percent of water in the beans. */
    moisture: z.number().min(0).max(40).nullable(),
    /** Percent of the weight that stays on screen 14 or larger. */
    screen14: z.number().min(0).max(100).nullable(),
    remarks: z.string().trim().max(300),
  })
  .refine(({ kind, shape, color }) => kind === 'washed' || (shape === null && color === null), {
    message: 'Only washed coffee is judged for its shape and color',
  });
export type EcxSheet = z.infer<typeof EcxSheetSchema>;

export const NewEcxSchema = z.strictObject({
  /** Chosen by the sender. Sending it again after a lost answer makes no second sheet. */
  id: z.uuid(),
  /** Milliseconds since it was graded, for a phone that had no internet. */
  ago: z
    .number()
    .int()
    .min(0)
    .max(90 * 24 * 60 * 60_000),
  sheet: EcxSheetSchema,
});
export type NewEcx = z.infer<typeof NewEcxSchema>;

/** A sheet is never changed. A corrected or completed one is a new one, and the newest counts. */
export const EcxGradingSchema = z.object({
  id: z.string(),
  gradedAt: z.iso.datetime(),
  /** Null when the account was removed. */
  gradedBy: z.string().nullable(),
  sheet: EcxSheetSchema,
});
export type EcxGrading = z.infer<typeof EcxGradingSchema>;

/** The lowest total of each grade, from the best one down. Below them all is under grade. */
export const ECX_GRADES = [
  { grade: '1', from: 85 },
  { grade: '2', from: 75 },
  { grade: '3', from: 63 },
  { grade: '4', from: 47 },
  { grade: '5', from: 31 },
  { grade: 'UG', from: 0 },
] as const satisfies { grade: Grade; from: number }[];

const gradeOf = (total: number): Grade =>
  ECX_GRADES.find(({ from }) => total >= from)?.grade ?? 'UG';

/** What share of the sample has a secondary defect, in percent. */
export const secondaryShare = (grams: number) => (grams * 100) / SAMPLE_GRAMS;

export function pointsOf(sheet: EcxSheet, part: EcxPart): number | null {
  if (part === 'primary') {
    return sheet.primary === null ? null : inBands(PRIMARY[sheet.kind], sheet.primary);
  }
  if (part === 'secondary') {
    const grams = sheet.secondaryGrams;
    return grams === null ? null : inBands(SECONDARY[sheet.kind], secondaryShare(grams));
  }
  return ECX_STEPS[part].find(({ id }) => id === sheet[part])?.points ?? null;
}

/** What the ECX asks of every coffee for export, in percent. */
const EXPORT = { moisture: 11.5, screen14: 85 };
export type ExportProblem = 'wet' | 'small';

export type EcxResult = {
  raw: number;
  cup: number;
  total: number;
  /** Null until every part is judged. */
  grade: Grade | null;
  missing: EcxPart[];
  /** Whether it can go on to the specialty assessment of the ECX. Null without a grade. */
  isForSpecialty: boolean | null;
  problems: ExportProblem[];
};

export const partsOf = (kind: EcxKind) => ({ raw: RAW[kind], cup: CUP });

export function judgeEcx(sheet: EcxSheet): EcxResult {
  const parts = partsOf(sheet.kind);
  const sum = (some: readonly EcxPart[]) =>
    some.reduce((total, part) => total + (pointsOf(sheet, part) ?? 0), 0);
  const raw = sum(parts.raw);
  const cup = sum(parts.cup);
  const missing = [...parts.raw, ...parts.cup].filter((part) => pointsOf(sheet, part) === null);
  const grade = missing.length === 0 ? gradeOf(raw + cup) : null;
  const problems: ExportProblem[] = [];
  if (sheet.moisture !== null && sheet.moisture > EXPORT.moisture) problems.push('wet');
  if (sheet.screen14 !== null && sheet.screen14 < EXPORT.screen14) problems.push('small');
  return {
    raw,
    cup,
    total: raw + cup,
    grade,
    missing,
    // Grade 2 also needs more than 45 points in the cup.
    isForSpecialty:
      grade === null ? null : grade === '1' || grade === '3' || (grade === '2' && cup > 45),
    problems,
  };
}

/** Null when the ECX has no table for this process, so a person has to choose. */
export const kindOf = (process: Process): EcxKind | null =>
  process === 'washed' ? 'washed' : process === 'natural' ? 'unwashed' : null;

/** The primary defects of the ECX, among the ones that the SCA form counts. */
const PRIMARY_IN_GREEN = ['fullBlack', 'fullSour', 'fungus', 'foreign', 'severeInsect'] as const;

/** What a grading of the green beans knows already, so nobody counts the same beans twice. */
export function fromGreen({ defects, screens, moisture }: Green) {
  const grams = Object.values(screens).reduce((total, some) => total + some, 0);
  return {
    primary: PRIMARY_IN_GREEN.reduce((total, id) => total + (defects[id] ?? 0), 0),
    moisture,
    screen14: grams === 0 ? null : Math.round(((grams - (screens.below ?? 0)) / grams) * 1000) / 10,
  };
}
