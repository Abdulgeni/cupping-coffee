import { expect, it } from 'vitest';
import { flavorFamilies, NotesSchema, noteColors } from '../src/index.js';

const ids = flavorFamilies.flatMap((family) => family.notes.map((note) => note.id));

it('has a different id for every flavor', () => {
  expect(new Set(ids).size).toBe(ids.length);
});

it('colors a bowl with the family of each flavor', () => {
  expect(noteColors(['jasmine', 'lemon', 'nothing'])).toEqual(['#b9a2f2', '#ffc53d']);
});

it.each([
  ['more than five flavors', ids.slice(0, 6)],
  ['an unknown flavor', ['petrol']],
  ['the same flavor twice', ['peach', 'peach']],
])('refuses %s', (_name, notes) => {
  expect(NotesSchema.safeParse(notes).success).toBe(false);
});
