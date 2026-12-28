import {
  gradeName,
  judgeEcx,
  judgeGreen,
  type LotDetail,
  marksOf,
  progressOf,
  STEPS,
  type StepMark,
  verdictName,
} from '@addis/contracts';

/** The parts of a lot page, in the order in which the lab works. */
export const LOT_PARTS = ['overview', 'green', 'roast', 'cup', 'ecx', 'decision'] as const;
export type LotPart = (typeof LOT_PARTS)[number];

export const partOf = (word: string): LotPart =>
  LOT_PARTS.find((part) => part === word) ?? 'overview';

export type PartTab = { part: LotPart; name: string; says: string; mark: StepMark | null };

/** What each part says in two words, and whether it is done. */
export function tabsOf(lot: LotDetail): PartTab[] {
  const marks = marksOf(progressOf(lot));
  const markOf = (step: (typeof STEPS)[number]['id']) =>
    marks[STEPS.findIndex(({ id }) => id === step)] ?? 'open';
  const [grading] = lot.gradings;
  const [roast] = lot.roasts;
  const [sheet] = lot.ecx;
  const [decision] = lot.decisions;
  const score = lot.cuppings.find(({ average }) => average !== null)?.average;
  const grade = sheet ? judgeEcx(sheet.sheet).grade : null;
  const isWithin = grading && judgeGreen(grading.green).reasons.length === 0;
  return [
    { part: 'overview', name: 'Overview', says: '', mark: null },
    {
      part: 'green',
      name: 'Green beans',
      says: grading ? (isWithin ? 'Within the limits' : 'Over the limits') : 'Not graded yet',
      mark: markOf('grade'),
    },
    {
      part: 'roast',
      name: 'Sample roasts',
      says: roast
        ? roast.roast.color === null
          ? 'Color not measured'
          : `Color ${roast.roast.color}`
        : 'Not roasted yet',
      mark: markOf('roast'),
    },
    {
      part: 'cup',
      name: 'Cuppings',
      says: score == null ? 'Not cupped yet' : score.toFixed(2),
      mark: markOf('cup'),
    },
    {
      part: 'ecx',
      name: 'ECX grade',
      says: sheet ? (grade ? gradeName(grade) : 'Not complete') : 'Not worked out',
      mark: grade ? 'done' : 'open',
    },
    {
      part: 'decision',
      name: 'Decision',
      says: decision ? verdictName(decision.verdict) : 'Not decided',
      mark: markOf('decide'),
    },
  ];
}
