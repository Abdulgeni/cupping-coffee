import { findProtocol, type Protocol, scoreSheet } from '@addis/protocols';
import { expect, it } from 'vitest';
import { emptySheet, type SheetAction, sheetReducer } from '../lib/sheet-state';

const cva = findProtocol('cva-affective') as Protocol;
const run = (...actions: SheetAction[]) => actions.reduce(sheetReducer(cva), emptySheet(cva));
const rate = (section: string, value: number): SheetAction => ({
  type: 'rate',
  section,
  value,
  advance: true,
});

it('moves to the next empty section after a new rating', () => {
  expect(run(rate('fragrance', 7)).active).toBe('aroma');
});

it('stays in place when a rating is corrected', () => {
  const state = run(
    rate('fragrance', 7),
    { type: 'select', section: 'fragrance' },
    rate('fragrance', 8),
  );
  expect(state.active).toBe('fragrance');
  expect(state.sheet.ratings.fragrance).toBe(8);
});

it('cycles a cup and forgets the defect type when no cup is defective', () => {
  const tap: SheetAction = { type: 'nextMark', cup: 2 };
  const defect = run(tap, tap, { type: 'defectType', value: 'moldy' });
  expect(defect.sheet.cups[2]?.mark).toBe('defect');
  expect(defect.sheet.defectType).toBe('moldy');
  const clean = sheetReducer(cva)(defect, tap);
  expect(clean.sheet.cups[2]?.mark).toBe('same');
  expect('defectType' in clean.sheet).toBe(false);
});

it('builds a sheet that the scoring engine accepts', () => {
  const sections = cva.sections.map((s) => rate(s.id, 9));
  const { sheet } = run(...sections, { type: 'nextMark', cup: 0 });
  expect(scoreSheet(cva, sheet)).toEqual({ status: 'complete', total: 98, deductions: 2 });
});
