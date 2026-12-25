import { z } from 'zod';
import data from './data/flavors.json' with { type: 'json' };

/** Our own flavor words. An id is saved with scores, so never rename or remove one. */
export type FlavorFamily = {
  id: string;
  name: string;
  color: string;
  notes: { id: string; name: string }[];
};

export const MAX_NOTES = 5;
export const flavorFamilies: readonly FlavorFamily[] = data;

const byId = new Map(
  flavorFamilies.flatMap((family) =>
    family.notes.map((note) => [note.id, { ...note, color: family.color }] as const),
  ),
);

export const findNote = (id: string) => byId.get(id);
export const noteColors = (ids: readonly string[]) =>
  ids.flatMap((id) => findNote(id)?.color ?? []);

export const NotesSchema = z
  .array(z.string().refine((id) => byId.has(id), 'Unknown flavor'))
  .max(MAX_NOTES)
  .refine((ids) => new Set(ids).size === ids.length, 'The same flavor twice');
