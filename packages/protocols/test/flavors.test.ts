import { expect, it } from 'vitest';
import { findNote, flavorFamilies, NotesSchema } from '../src/index.js';

const ids = flavorFamilies.flatMap((family) => family.notes.map((note) => note.id));

it('has a different id for every flavor', () => {
  expect(new Set(ids).size).toBe(ids.length);
});

it('colors a flavor like its family', () => {
  expect(findNote('jasmine')?.color).toBe('#b9a2f2');
  expect(findNote('nothing')).toBeUndefined();
});

it.each([
  ['more than five flavors', ids.slice(0, 6)],
  ['an unknown flavor', ['petrol']],
  ['the same flavor twice', ['peach', 'peach']],
])('refuses %s', (_name, notes) => {
  expect(NotesSchema.safeParse(notes).success).toBe(false);
});
