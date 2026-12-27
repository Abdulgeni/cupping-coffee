import { describe, expect, it } from 'vitest';
import {
  EcxSheetSchema,
  factCells,
  GreenSchema,
  NewDecisionSchema,
  newerThan,
  sayFacts,
  weigh,
} from '../src/index.js';
import cases from './decision.json' with { type: 'json' };

const GREEN = {
  screens: {},
  moisture: null,
  waterActivity: null,
  color: null,
  isOdorClean: null,
  remarks: '',
};
const SHEET = {
  cleanness: null,
  acidity: null,
  body: null,
  flavor: null,
  moisture: null,
  screen14: null,
  remarks: '',
};

describe('what a decision is based on', () => {
  it.each(cases.lots)('$name', ({ gradings, ecx, cuppings, basis, facts, cells, says }) => {
    const result = weigh({
      gradings: gradings.map(({ id, defects }) => ({
        id,
        green: GreenSchema.parse({ ...GREEN, defects }),
      })),
      ecx: ecx.map(({ id, sheet }) => ({
        id,
        sheet: EcxSheetSchema.parse({ ...SHEET, ...sheet }),
      })),
      cuppings,
    });
    expect(result).toEqual({ basis, facts });
    expect(factCells(result.facts).map((cell) => [cell.value, cell.note, cell.isBad])).toEqual(
      cells,
    );
    expect(sayFacts(result.facts)).toBe(says);
  });

  it.each(cases.newer)('knows what is newer: $newer', ({ then, now, newer }) => {
    expect(newerThan(then, now)).toEqual(newer);
  });
});

it('needs a reason in words', () => {
  const decision = {
    id: crypto.randomUUID(),
    ago: 0,
    verdict: 'approved',
    basis: { score: null, ecx: null, green: null },
  };
  expect(NewDecisionSchema.safeParse({ ...decision, reason: 'Clean and sweet' }).success).toBe(
    true,
  );
  expect(NewDecisionSchema.safeParse({ ...decision, reason: '   ' }).success).toBe(false);
  expect(NewDecisionSchema.safeParse(decision).success).toBe(false);
});
