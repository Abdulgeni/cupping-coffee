import { expect, it } from 'vitest';
import { draftOf, EMPTY_DRAFT, readDraft } from '../lib/green-draft';

const read = (part: object) => readDraft({ ...EMPTY_DRAFT, ...part });

it('reads a form with nothing found as clean beans', () => {
  expect(read({ defects: { shell: '', broken: '0' } })).toMatchObject({
    green: { defects: {}, screens: {}, moisture: null, color: null, isOdorClean: null },
  });
});

it('takes a comma, and comes back the same for a correction', () => {
  const result = read({
    defects: { shell: '7' },
    screens: { '16': '200,5', below: '149.5' },
    moisture: '10,8',
    odor: 'strange',
    color: 'greenish',
  });
  if ('problem' in result) throw new Error(result.problem);
  expect(result.green).toMatchObject({ moisture: 10.8, isOdorClean: false });
  expect(result.green.screens).toEqual({ '16': 200.5, below: 149.5 });
  expect(readDraft(draftOf(result.green))).toEqual(result);
});

it('says what is wrong', () => {
  expect(read({ screens: { '16': '300' } })).toEqual({
    problem: 'The screens add up to 300 g. They have to come to about 350 g, or stay empty.',
  });
  expect(read({ defects: { shell: '9999' } })).toEqual({
    problem: 'Check the number for \u201cShell\u201d.',
  });
  expect(read({ moisture: 'wet' })).toMatchObject({ problem: expect.stringContaining('moisture') });
  expect(read({ waterActivity: '55' })).toMatchObject({
    problem: expect.stringContaining('water activity'),
  });
});
