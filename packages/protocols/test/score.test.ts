import { describe, expect, it } from 'vitest';
import vectors from '../src/data/vectors.json' with { type: 'json' };
import { findProtocol, InvalidSheetError, SheetSchema, scoreSheet } from '../src/index.js';

const score = (input: unknown) => {
  const sheet = SheetSchema.parse(input);
  const protocol = findProtocol(sheet.protocolId, sheet.protocolVersion);
  if (!protocol) throw new Error(`No protocol for ${sheet.protocolId}`);
  return scoreSheet(protocol, sheet);
};

describe('shared scoring examples', () => {
  it.each(vectors)('$name', ({ sheet, expected }) => {
    expect(score(sheet)).toEqual(expected);
  });
});

describe('sheets that do not fit the form', () => {
  const good = SheetSchema.parse(vectors[0]?.sheet);
  const cups = (mark: string) => good.cups.map((cup) => ({ ...cup, mark }));

  it.each([
    ['a rating above the scale', { ratings: { ...good.ratings, flavor: 10 } }],
    ['a rating between steps', { ratings: { ...good.ratings, flavor: 7.5 } }],
    ['an unknown section', { ratings: { ...good.ratings, body: 7 } }],
    ['too few cups', { cups: good.cups.slice(1) }],
    ['an unknown cup mark', { cups: cups('fault') }],
    ['an unknown defect type', { cups: cups('defect'), defectType: 'smoky' }],
    ['a defect type with no defect', { defectType: 'moldy' }],
  ])('rejects %s', (_name, change) => {
    expect(() => score({ ...good, ...change })).toThrow(InvalidSheetError);
  });
});
