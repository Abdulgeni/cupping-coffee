import type { Protocol } from '@addis/protocols';
import { z } from 'zod';

/**
 * Scoring forms that a lab makes itself. They are always scored out of 100, so their
 * results read like those of the other forms. A form keeps its scale for good, and a
 * change makes a new version: the tables of before keep the version they were scored with.
 */

export const MAX_FORMS = 20;
export const MAX_PARTS = 12;
export const MAX_CHECKS = 3;

export const SCALES = {
  '1-9': { name: '1 to 9', min: 1, max: 9, step: 1 },
  '1-5': { name: '1 to 5', min: 1, max: 5, step: 1 },
  '1-10': { name: '1 to 10, in halves', min: 1, max: 10, step: 0.5 },
  '6-10': { name: '6 to 10, in quarters', min: 6, max: 10, step: 0.25 },
} as const;
export type ScaleId = keyof typeof SCALES;
const ScaleIdSchema = z.enum(Object.keys(SCALES) as [ScaleId, ...ScaleId[]]);

const label = z.string().trim().min(1).max(20);
const Item = z.strictObject({
  /** Given for a part that the form already has, so that it stays the same part. */
  id: z.string().max(20).optional(),
  label,
});
const unlike = (items: { label: string }[]) =>
  new Set(items.map((item) => item.label.toLowerCase())).size === items.length;

export const FormFieldsSchema = z.strictObject({
  name: z.string().trim().min(2).max(40),
  cups: z.number().int().min(1).max(10),
  parts: z.array(Item).min(1).max(MAX_PARTS).refine(unlike, 'Two parts have the same name'),
  checks: z.array(Item).max(MAX_CHECKS).refine(unlike, 'Two checks have the same name'),
});
export const NewFormSchema = FormFieldsSchema.extend({ scale: ScaleIdSchema });
export type FormFields = z.infer<typeof FormFieldsSchema>;
export type NewForm = z.infer<typeof NewFormSchema>;

export const OwnFormSchema = z.object({
  id: z.string(),
  version: z.number().int(),
  name: z.string(),
  cups: z.number().int(),
  scale: ScaleIdSchema,
  parts: z.array(z.object({ id: z.string(), label: z.string() })),
  checks: z.array(z.object({ id: z.string(), label: z.string() })),
});
export type OwnForm = z.infer<typeof OwnFormSchema>;
export const OwnFormsSchema = z.object({ forms: z.array(OwnFormSchema) });

export const CHECK_POINTS = 2;
const MARKS = [
  { id: 'taint', label: 'Taint', deduct: 2 },
  { id: 'fault', label: 'Fault', deduct: 4 },
];

/** The same shape as a standard form, so every screen that scores can use it as it is. */
export function formToProtocol(id: string, version: number, form: OwnFormContent): Protocol {
  const { min, max, step } = SCALES[form.scale];
  const most = form.parts.length * max + form.checks.length * form.cups * CHECK_POINTS;
  return {
    id,
    version,
    name: form.name,
    standard: 'Our own form',
    cups: form.cups,
    sections: [
      ...form.parts.map((part) => ({ kind: 'scale' as const, ...part, min, max, step })),
      ...form.checks.map((check) => ({
        kind: 'cupCheck' as const,
        ...check,
        pointsPerCup: CHECK_POINTS,
      })),
    ],
    marks: MARKS,
    total: { weight: 100 / most, offset: 0, roundTo: 0.25 },
  };
}
export type OwnFormContent = Omit<OwnForm, 'id' | 'version'>;
