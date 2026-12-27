import { protocols } from '@addis/protocols';
import { describe, expect, it } from 'vitest';
import {
  canDescribe,
  DescriptionSchema,
  describeTogether,
  EMPTY_DESCRIPTION,
  levelOf,
  missingStrengths,
  sayDescribed,
} from '../src/index.js';
import cases from './description.json' with { type: 'json' };

const read = (value: unknown) => DescriptionSchema.parse(value);

describe('how strong a coffee is', () => {
  it.each(cases.levels)('$strength is $level', ({ strength, level }) => {
    expect(levelOf(strength)).toBe(level);
  });

  it.each(cases.missing)('knows what is open: $missing', ({ strengths, missing }) => {
    expect(missingStrengths(read({ ...EMPTY_DESCRIPTION, strengths }))).toEqual(missing);
  });

  it.each(cases.together)('$name', ({ all, described, says }) => {
    const result = describeTogether(all.map(read));
    expect(result).toEqual(described);
    expect(result ? sayDescribed(result) : '').toBe(says);
  });
});

it('takes whole numbers from 0 to 15, and two words of a kind', () => {
  const isFine = (part: object) =>
    DescriptionSchema.safeParse({ ...EMPTY_DESCRIPTION, ...part }).success;
  expect(isFine({ strengths: { flavor: 0, acidity: 15 } })).toBe(true);
  expect(isFine({ strengths: { flavor: 16 } })).toBe(false);
  expect(isFine({ strengths: { flavor: 7.5 } })).toBe(false);
  expect(isFine({ strengths: { overall: 7 } })).toBe(false);
  expect(isFine({ tastes: ['sweet', 'sour'] })).toBe(true);
  expect(isFine({ tastes: ['sweet', 'sour', 'bitter'] })).toBe(false);
  expect(isFine({ feels: ['smooth', 'smooth'] })).toBe(false);
});

it('fits the forms that rate the same seven parts', () => {
  expect(protocols.filter(canDescribe).map(({ id }) => id)).toEqual(['cva-affective']);
});
