import { z } from 'zod';

const id = z.string().regex(/^[a-zA-Z][a-zA-Z0-9-]{0,63}$/);

const scaleSection = z.object({
  kind: z.literal('scale'),
  id,
  label: z.string().min(1),
  min: z.number(),
  max: z.number(),
  step: z.number().positive(),
});

const cupCheckSection = z.object({
  kind: z.literal('cupCheck'),
  id,
  label: z.string().min(1),
  pointsPerCup: z.number().positive(),
});

const mark = z.object({
  id,
  label: z.string().min(1),
  /** Points removed for each cup with this mark. */
  deduct: z.number().nonnegative(),
  /** A cup with this mark is also counted under this other mark. */
  also: id.optional(),
  /** ...except when every cup carries the mark, because the coffee is then uniform. */
  alsoUnlessEveryCup: z.boolean().optional(),
  /** When present, the sheet must name one of these before it can be scored. */
  types: z.array(z.string().min(1)).min(1).optional(),
});

/** A scoring form described as data. New forms are new files, never new code. */
export const ProtocolSchema = z.object({
  id,
  version: z.int().positive(),
  name: z.string().min(1),
  standard: z.string().min(1),
  cups: z.int().min(1).max(20),
  sections: z.array(z.discriminatedUnion('kind', [scaleSection, cupCheckSection])).min(1),
  marks: z.array(mark),
  /** A word for each step of the scale, lowest first. */
  ratingWords: z.array(z.string().min(1)).optional(),
  total: z.object({
    weight: z.number().positive(),
    offset: z.number(),
    roundTo: z.number().positive(),
  }),
});

/** What one cupper records for one coffee. */
export const SheetSchema = z.strictObject({
  protocolId: id,
  protocolVersion: z.int().positive(),
  ratings: z.record(id, z.number()),
  cups: z
    .array(z.strictObject({ mark: id, failed: z.array(id).max(20) }))
    .min(1)
    .max(20),
  defectType: z.string().min(1).max(40).optional(),
});

export const ScoreSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('complete'), total: z.number(), deductions: z.number() }),
  z.object({ status: z.literal('incomplete'), missing: z.array(z.string()) }),
]);

export const ProtocolPageSchema = z.object({
  items: z.array(ProtocolSchema),
  nextCursor: z.string().nullable(),
});

export type Protocol = z.infer<typeof ProtocolSchema>;
export type Section = Protocol['sections'][number];
export type Sheet = z.infer<typeof SheetSchema>;
export type Score = z.infer<typeof ScoreSchema>;
export type ProtocolPage = z.infer<typeof ProtocolPageSchema>;
