import type { Green } from '@addis/contracts';
import { expect, it } from 'vitest';
import { draftOf, type EcxDraft, freshDraft, readDraft } from '../lib/ecx-draft';

const GREEN: Green = {
  defects: { fullBlack: 2, shell: 9 },
  screens: { '16': 300, below: 50 },
  moisture: 11.2,
  waterActivity: null,
  color: null,
  isOdorClean: null,
  remarks: '',
};
const grading = { id: 'g', gradedAt: '2026-12-26T09:00:00.000Z', gradedBy: null, green: GREEN };
const fresh = freshDraft({ process: 'washed', gradings: [] });
const read = (part: Partial<EcxDraft>) => readDraft({ ...fresh, ...part });

it('starts with what the grading of the green beans found', () => {
  expect(freshDraft({ process: 'natural', gradings: [grading] })).toMatchObject({
    kind: 'unwashed',
    primary: '2',
    moisture: '11.2',
    screen14: '85.7',
    secondaryGrams: '',
  });
  expect(freshDraft({ process: 'honey', gradings: [] })).toMatchObject({ kind: '', primary: '' });
});

it('takes a comma, and comes back the same for a correction', () => {
  const result = read({ primary: '3', secondaryGrams: '17,5', shape: 'good', flavor: 'fair' });
  if ('problem' in result) throw new Error(result.problem);
  expect(result.sheet).toMatchObject({ primary: 3, secondaryGrams: 17.5, acidity: null });
  expect(readDraft(draftOf(result.sheet))).toEqual(result);
});

it('leaves out the shape and the color of natural coffee', () => {
  expect(read({ kind: 'unwashed', shape: 'good', color: 'faded', odor: 'clean' })).toMatchObject({
    sheet: { shape: null, color: null, odor: 'clean' },
  });
});

it('says what is wrong', () => {
  const wrong = (part: Partial<EcxDraft>) => {
    const result = read(part);
    return 'problem' in result ? result.problem : '';
  };
  expect(wrong({ kind: '' })).toBe('Choose washed or natural.');
  expect(wrong({ primary: '2.5' })).toContain('primary defects');
  expect(wrong({ secondaryGrams: '400' })).toContain('secondary defects');
  expect(wrong({ moisture: 'wet' })).toContain('moisture');
  expect(wrong({ screen14: '101' })).toContain('screen 14');
});
