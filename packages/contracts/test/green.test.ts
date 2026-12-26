import { describe, expect, it } from 'vitest';
import {
  evenScreen,
  type Green,
  GreenSchema,
  judgeGreen,
  moistureProblem,
  sieve,
} from '../src/index.js';
import cases from './green.json' with { type: 'json' };

const EMPTY: Green = {
  defects: {},
  screens: {},
  moisture: null,
  waterActivity: null,
  color: null,
  isOdorClean: null,
  remarks: '',
};
const readGreen = (part: object) => GreenSchema.parse({ ...EMPTY, ...part });

describe('the verdict on green beans', () => {
  it.each(cases.verdicts)('$name', ({ green, category1, category2, reasons }) => {
    expect(judgeGreen(readGreen(green))).toEqual({ category1, category2, reasons });
  });
});

describe('the sizes', () => {
  it.each(cases.sieves)('finds the screen for $screens', ({ screens, even }) => {
    expect(evenScreen(readGreen({ screens }).screens)).toBe(even);
  });

  it('gives shares of what was weighed', () => {
    const rows = sieve({ '16': 276, '14': 69 });
    expect(rows.filter((row) => row.grams > 0).map((row) => row.share)).toEqual([0.8, 0.2]);
  });

  it('refuses screens that miss a part of the sample', () => {
    expect(GreenSchema.safeParse({ ...EMPTY, screens: { '16': 300 } }).success).toBe(false);
    expect(GreenSchema.safeParse({ ...EMPTY, screens: { '16': 346 } }).success).toBe(true);
  });
});

it('knows the moisture that is too low and too high for export', () => {
  expect([7.9, 8, 12.5, 12.6, null].map(moistureProblem)).toEqual(['dry', null, null, 'wet', null]);
});

it('refuses a defect that does not exist, and half a bean', () => {
  expect(GreenSchema.safeParse({ ...EMPTY, defects: { ugly: 1 } }).success).toBe(false);
  expect(GreenSchema.safeParse({ ...EMPTY, defects: { shell: 1.5 } }).success).toBe(false);
});
