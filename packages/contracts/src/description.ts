import type { Protocol } from '@addis/protocols';
import { z } from 'zod';

/**
 * How strong each part of a coffee is. It says nothing about how good it is, so it never
 * changes a score. The scale, the main tastes and the words for the mouthfeel follow SCA
 * standard 103-2024. For flavors the lab uses its own words. The phone app has the same rules
 * in `lib/core/description.dart`, and `test/description.json` checks both.
 */

export const STRENGTHS = [
  { id: 'fragrance', name: 'Fragrance' },
  { id: 'aroma', name: 'Aroma' },
  { id: 'flavor', name: 'Flavor' },
  { id: 'aftertaste', name: 'Aftertaste' },
  { id: 'acidity', name: 'Acidity' },
  { id: 'sweetness', name: 'Sweetness' },
  { id: 'mouthfeel', name: 'Mouthfeel' },
] as const;
export type Strength = (typeof STRENGTHS)[number]['id'];
export const MAX_STRENGTH = 15;
/** Up to two main tastes, and up to two words for the mouthfeel. */
export const MAX_CHOSEN = 2;

export const TASTES = [
  { id: 'salty', name: 'Salty' },
  { id: 'sour', name: 'Sour' },
  { id: 'sweet', name: 'Sweet' },
  { id: 'bitter', name: 'Bitter' },
  { id: 'umami', name: 'Umami' },
] as const;
export const FEELS = [
  { id: 'rough', name: 'Rough' },
  { id: 'oily', name: 'Oily' },
  { id: 'smooth', name: 'Smooth' },
  { id: 'drying', name: 'Mouth-drying' },
  { id: 'metallic', name: 'Metallic' },
] as const;

const idsOf = <T extends string>(list: readonly { id: T }[]) =>
  z.enum(list.map(({ id }) => id) as [T, ...T[]]);
const some = <T extends string>(list: readonly { id: T }[]) =>
  z
    .array(idsOf(list))
    .max(MAX_CHOSEN)
    .refine((ids) => new Set(ids).size === ids.length, 'The same word twice');

export const DescriptionSchema = z.strictObject({
  strengths: z.partialRecord(idsOf(STRENGTHS), z.number().int().min(0).max(MAX_STRENGTH)),
  tastes: some(TASTES),
  feels: some(FEELS),
});
export type Description = z.infer<typeof DescriptionSchema>;
export const EMPTY_DESCRIPTION: Description = { strengths: {}, tastes: [], feels: [] };

/** Only a form that rates the same parts can be described next to it. */
export const canDescribe = ({ sections }: Protocol) =>
  STRENGTHS.every(({ id }) => sections.some((part) => part.kind === 'scale' && part.id === id));

export const missingStrengths = ({ strengths }: Description): Strength[] =>
  STRENGTHS.flatMap(({ id }) => (strengths[id] === undefined ? [id] : []));

/** The three words under the scale. An average can lie between two whole numbers. */
export const levelOf = (strength: number) =>
  strength <= 5 ? 'Low' : strength <= 10 ? 'Medium' : 'High';

const CountsSchema = z.array(z.object({ id: z.string(), count: z.number().int() }));
export const DescribedSchema = z.object({
  /** How many cuppers described the coffee. */
  cuppers: z.number().int(),
  /** The average of these cuppers, for each part that somebody rated. */
  strengths: z.partialRecord(idsOf(STRENGTHS), z.number()),
  /** The most chosen first. */
  tastes: CountsSchema,
  feels: CountsSchema,
});
export type Described = z.infer<typeof DescribedSchema>;

function countOf(order: readonly { id: string }[], chosen: string[]) {
  return order
    .map(({ id }) => ({ id, count: chosen.filter((one) => one === id).length }))
    .filter(({ count }) => count > 0)
    .toSorted((a, b) => b.count - a.count);
}

/** What several cuppers found together. Null when nobody described the coffee. */
export function describeTogether(all: Description[]): Described | null {
  const given = all.filter(({ strengths }) => Object.keys(strengths).length > 0);
  if (given.length === 0) return null;
  const strengths: Described['strengths'] = {};
  for (const { id } of STRENGTHS) {
    const values = given.flatMap((one) => one.strengths[id] ?? []);
    if (values.length === 0) continue;
    strengths[id] = values.reduce((sum, value) => sum + value, 0) / values.length;
  }
  return {
    cuppers: given.length,
    strengths,
    tastes: countOf(
      TASTES,
      given.flatMap((one) => one.tastes),
    ),
    feels: countOf(
      FEELS,
      given.flatMap((one) => one.feels),
    ),
  };
}

const namesOf = (list: readonly { id: string; name: string }[], chosen: { id: string }[]) =>
  chosen
    .slice(0, MAX_CHOSEN)
    .map(({ id }) => list.find((one) => one.id === id)?.name.toLowerCase() ?? id)
    .join(' and ');

/** The main tastes and the mouthfeel, such as "Tastes sweet and sour. Feels smooth." */
export function sayDescribed({ tastes, feels }: Described): string {
  return [
    tastes.length > 0 ? `Tastes ${namesOf(TASTES, tastes)}.` : '',
    feels.length > 0 ? `Feels ${namesOf(FEELS, feels)}.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}
