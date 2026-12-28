import { z } from 'zod';

/**
 * What kinds of tables there are. The phone app has the same rules in `lib/core/tables.dart`,
 * and `test/tables.json` checks both.
 */

export const TABLE_KINDS = [
  {
    id: 'blind',
    name: 'Blind',
    text: 'Cuppers see only codes. You know the names, so your own scores do not count.',
  },
  {
    id: 'double',
    name: 'Double-blind',
    text: 'You put a tag on each sample, and a helper swaps the tags for codes. Nobody can connect a name to a code, so your scores count too.',
  },
  {
    id: 'open',
    name: 'Open',
    text: 'Everybody sees the names. Good for training and for a quick look. The scores do not count for a lot.',
  },
] as const;
export const TableKindSchema = z.enum(['blind', 'double', 'open']);
export type TableKind = z.infer<typeof TableKindSchema>;

export const CODE_STYLES = [
  { id: 'digits', name: 'Three digits', example: '482' },
  { id: 'letters', name: 'Three letters', example: 'KTR' },
  { id: 'alphabet', name: 'A, B, C', example: 'A' },
  { id: 'count', name: '1, 2, 3', example: '1' },
] as const;
export const CodeStyleSchema = z.enum(['digits', 'letters', 'alphabet', 'count']);
export type CodeStyle = z.infer<typeof CodeStyleSchema>;

export const CATEGORIES = [
  { id: 'arrival', name: 'Arrival' },
  { id: 'offer', name: 'Offer sample' },
  { id: 'preshipment', name: 'Pre-shipment' },
  { id: 'quality', name: 'Quality check' },
  { id: 'training', name: 'Training' },
  { id: 'competition', name: 'Competition' },
  { id: 'other', name: 'Other' },
] as const;
export const CategorySchema = z.enum([
  'arrival',
  'offer',
  'preshipment',
  'quality',
  'training',
  'competition',
  'other',
]);
export type Category = z.infer<typeof CategorySchema>;
export const categoryName = (id: Category) => CATEGORIES.find((one) => one.id === id)?.name ?? id;

/** Codes such as A and B must not look like the tags of the same table. */
export const tagsFor = (style: CodeStyle, howMany: number): string[] =>
  Array.from({ length: howMany }, (_, i) =>
    style === 'alphabet' ? String(i + 1) : String.fromCharCode(65 + i),
  );

const SOON = 12 * 60 * 60 * 1000;
/** A table for next week does not wait for anybody today. */
export const isDue = (heldAt: string | null, now: number) =>
  heldAt === null || Date.parse(heldAt) - now <= SOON;

/** Every code has its own swirl in the bowl, also a code with letters. */
export const seedOfCode = (code: string): number =>
  /^\d+$/.test(code)
    ? Number(code)
    : [...code].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0);
