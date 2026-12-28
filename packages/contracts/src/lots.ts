import { z } from 'zod';
import { PageQuerySchema, pageOf } from './accounts.js';
import { DecisionSchema, VerdictSchema } from './decision.js';
import { EcxGradingSchema, type Grade, GradeSchema } from './ecx.js';
import { GradingSchema } from './green.js';
import { SampleRoastSchema } from './roast.js';
import { ProcessSchema } from './sessions.js';
import { type Progress, StepSchema } from './steps.js';
import { TableKindSchema } from './tables.js';

/** Coffee lots. Only judges and admins see them. */

const id = z.string().min(1).max(64);
/** An empty text means that nobody knows it yet. */
const text = (max: number) => z.string().trim().max(max);
const whole = (min: number, max: number) => z.number().int().min(min).max(max).nullable();

export const LotFieldsSchema = z
  .strictObject({
    name: text(80).min(1),
    /** The name that buyers know, such as Yirgacheffe or Guji. */
    region: text(80),
    /** The woreda, and the kebele when it is known. */
    place: text(80),
    /** The washing station or the farm. */
    station: text(80),
    process: ProcessSchema,
    variety: text(80),
    /** Meters above sea level. */
    altitudeFrom: whole(0, 5000),
    altitudeTo: whole(0, 5000),
    /** The year in which the harvest starts: 2026 for the harvest of 2026/27. */
    harvest: whole(2000, 2100),
    grade: GradeSchema.nullable(),
    bags: whole(0, 100_000),
    bagKg: z.number().min(1).max(1000),
    /** Percent of water in the green beans. */
    moisture: z.number().min(0).max(100).nullable(),
    /** The number on the bags or in the papers. */
    reference: text(40),
    remarks: text(500),
  })
  .refine((lot) => lot.altitudeTo === null || (lot.altitudeFrom ?? Infinity) <= lot.altitudeTo, {
    path: ['altitudeTo'],
    message: 'The higher altitude comes second',
  });

export const NewLotSchema = z.strictObject({
  /** Chosen by the sender. Sending it again after a lost answer makes no second lot. */
  id: z.uuid(),
  lot: LotFieldsSchema,
});
export const LotStateSchema = z.strictObject({ isAway: z.boolean() });

export const LotSchema = z.object({
  id,
  ...LotFieldsSchema.shape,
  createdAt: z.iso.datetime(),
  /** Sold out or no longer needed. Its history stays. */
  isAway: z.boolean(),
});

const NoteCountsSchema = z.array(z.object({ id: z.string(), count: z.number().int() }));

/** Only revealed tables are counted here, because the others are still blind. */
export const LotSummarySchema = LotSchema.extend({
  cuppings: z.number().int(),
  latest: z
    .object({
      coffeeId: id,
      average: z.number(),
      revealedAt: z.iso.datetime(),
      notes: NoteCountsSchema,
    })
    .nullable(),
  /** Full defects of the newest grading. Null when nobody graded the green beans. */
  green: z
    .object({
      category1: z.number().int(),
      category2: z.number().int(),
      isWithin: z.boolean(),
    })
    .nullable(),
  /** The newest decision. Null when nobody decided. */
  verdict: VerdictSchema.nullable(),
  /** The newest ECX sheet. Null when there is none, or when it is not complete. */
  ecx: z.object({ grade: GradeSchema, total: z.number().int() }).nullable(),
  /** The newest sample roast. */
  roast: SampleRoastSchema.nullable(),
});

export const LotDetailSchema = LotSchema.extend({
  /** Newest first, and at most the last 20. The first one counts. */
  gradings: z.array(GradingSchema),
  /** Newest first, and at most the last 20. The first one counts. */
  decisions: z.array(DecisionSchema),
  /** The ECX sheets, newest first, and at most the last 20. The first one counts. */
  ecx: z.array(EcxGradingSchema),
  /** Newest first, and at most the last 20. */
  roasts: z.array(SampleRoastSchema),
  /** Newest first, and at most the last 50. */
  cuppings: z.array(
    z.object({
      coffeeId: id,
      /** Null when this person was not part of the session, so they cannot open it. */
      sessionId: id.nullable(),
      sessionName: z.string(),
      revealedAt: z.iso.datetime(),
      /** At an open table everybody knew the names, so it has no blind score. */
      kind: TableKindSchema,
      form: z.object({ id, name: z.string() }),
      /** The average of the blind scores. Null when nobody scored it blind. */
      average: z.number().nullable(),
      cuppers: z.number().int(),
      notes: NoteCountsSchema,
    }),
  ),
});

export const LotQuerySchema = PageQuerySchema.extend({
  find: text(80).default(''),
  away: z.enum(['yes', 'no']).default('no'),
  /** Only the lots that wait for this step. */
  step: StepSchema.optional(),
});

/** The marks on the way of a lot, from its card or from its page. */
export function progressOf(lot: LotSummary | LotDetail): Progress {
  if ('gradings' in lot) {
    return {
      isGraded: lot.gradings.length > 0,
      isRoasted: lot.roasts.length > 0,
      isCupped: lot.cuppings.some(({ average }) => average !== null),
      verdict: lot.decisions[0]?.verdict ?? null,
    };
  }
  return {
    isGraded: lot.green !== null,
    isRoasted: lot.roast !== null,
    isCupped: lot.latest !== null,
    verdict: lot.verdict,
  };
}

export const MOST_COMPARED = 4;
export const CompareQuerySchema = z.object({
  /** The ids of the lots, with commas between them. */
  ids: z
    .string()
    .max(400)
    .transform((list) => [...new Set(list.split(',').filter(Boolean))])
    .pipe(z.array(id).min(2).max(MOST_COMPARED)),
});
/** Lots next to each other, in the order in which somebody chose them. */
export const ComparisonSchema = z.object({
  lots: z.array(
    LotSummarySchema.extend({
      /** The latest blind table. Null when nobody cupped the lot. */
      cup: z
        .object({
          form: z.object({ id, name: z.string() }),
          cuppers: z.number().int(),
          profile: z.record(z.string(), z.number()),
        })
        .nullable(),
    }),
  ),
});
/** One A4 page has room for ten labels. */
export const LABELS_ON_PAGE = 10;
export const LabelQuerySchema = z.object({
  count: z.coerce.number().int().min(1).max(100).default(LABELS_ON_PAGE),
});
export const LotPageSchema = pageOf(LotSummarySchema);

const meters = new Intl.NumberFormat('en');

/** What buyers ask about, in words. The website and the PDF report say it the same way. */
export const harvestName = (year: number) => `${year}/${String((year + 1) % 100).padStart(2, '0')}`;
export const gradeName = (grade: Grade) => (grade === 'UG' ? 'Under grade' : `Grade ${grade}`);
export function altitudeName(from: number, to: number | null) {
  const isRange = to !== null && to !== from;
  return `${meters.format(from)}${isRange ? ` to ${meters.format(to)}` : ''} m`;
}

export type LotFields = z.infer<typeof LotFieldsSchema>;
export type NewLot = z.infer<typeof NewLotSchema>;
export type LotState = z.infer<typeof LotStateSchema>;
export type Lot = z.infer<typeof LotSchema>;
export type LotSummary = z.infer<typeof LotSummarySchema>;
export type LotDetail = z.infer<typeof LotDetailSchema>;
export type LotQuery = z.infer<typeof LotQuerySchema>;
export type CompareQuery = z.infer<typeof CompareQuerySchema>;
export type Comparison = z.infer<typeof ComparisonSchema>;
export type LabelQuery = z.infer<typeof LabelQuerySchema>;
export type LotPage = z.infer<typeof LotPageSchema>;
