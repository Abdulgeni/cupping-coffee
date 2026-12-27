import { describe, expect, it } from 'vitest';
import {
  ECX_GRADES,
  type EcxPart,
  EcxSheetSchema,
  fromGreen,
  GreenSchema,
  judgeEcx,
  kindOf,
  mostOf,
  partsOf,
  pointsOf,
} from '../src/index.js';
import cases from './ecx.json' with { type: 'json' };

const EMPTY = {
  primary: null,
  secondaryGrams: null,
  shape: null,
  color: null,
  odor: null,
  cleanness: null,
  acidity: null,
  body: null,
  flavor: null,
  moisture: null,
  screen14: null,
  remarks: '',
};
const read = (part: object) => EcxSheetSchema.parse({ kind: 'washed', ...EMPTY, ...part });

describe('the calculated ECX grade', () => {
  it.each(cases.results)('$name', ({ name: _, sheet, ...result }) => {
    const { problems, total, ...judged } = judgeEcx(read(sheet));
    expect(judged).toEqual(result);
    expect([total, problems]).toEqual([result.raw + result.cup, []]);
  });

  it.each(cases.bands)(
    'gives points for $part in $kind coffee',
    ({ kind, part, values, points }) => {
      const key = part === 'primary' ? 'primary' : 'secondaryGrams';
      const given = values.map((value) => pointsOf(read({ kind, [key]: value }), part as EcxPart));
      expect(given).toEqual(points);
    },
  );

  it.each(cases.exports)('knows the limits for export: $moisture and $screen14', (row) => {
    const { problems, ...measured } = row;
    expect(judgeEcx(read(measured)).problems).toEqual(problems);
  });
});

it.each(['washed', 'unwashed'] as const)('has 40 points for raw and 60 for cup: %s', (kind) => {
  const sum = (parts: readonly EcxPart[]) =>
    parts.reduce((total, part) => total + mostOf(kind, part), 0);
  const { raw, cup } = partsOf(kind);
  expect([sum(raw), sum(cup)]).toEqual([40, 60]);
  expect(ECX_GRADES.at(-1)?.from).toBe(0);
});

it.each(cases.fromGreen)('takes over what the green grading knows: $primary', (row) => {
  const { primary, screen14, ...green } = row;
  const known = fromGreen(
    GreenSchema.parse({
      ...green,
      waterActivity: null,
      color: null,
      isOdorClean: null,
      remarks: '',
    }),
  );
  expect(known).toEqual({ primary, moisture: green.moisture, screen14 });
});

it('refuses a shape for natural coffee, and words that do not exist', () => {
  const sheet = { kind: 'unwashed', ...EMPTY };
  expect(EcxSheetSchema.safeParse(sheet).success).toBe(true);
  expect(EcxSheetSchema.safeParse({ ...sheet, shape: 'good' }).success).toBe(false);
  expect(EcxSheetSchema.safeParse({ ...sheet, odor: 'lovely' }).success).toBe(false);
  expect(EcxSheetSchema.safeParse({ ...sheet, secondaryGrams: 351 }).success).toBe(false);
});

it('leaves the choice to a person when the ECX has no table for a process', () => {
  expect((['washed', 'natural', 'honey', 'anaerobic', 'other'] as const).map(kindOf)).toEqual([
    'washed',
    'unwashed',
    null,
    null,
    null,
  ]);
});
