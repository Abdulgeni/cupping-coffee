import {
  ECX_PARTS,
  ECX_STEPS,
  type EcxPart,
  type EcxResult,
  type EcxSheet,
  type ExportProblem,
  gradeName,
  secondaryShare,
} from '@addis/contracts';
import { plural } from './words';

export const ecxTitle = ({ grade }: EcxResult) =>
  grade === null ? 'Not complete yet' : gradeName(grade);

export const sayMissing = ({ missing }: EcxResult) =>
  missing.length === 0
    ? ''
    : `Still missing: ${missing.map((part) => ECX_PARTS[part].toLowerCase()).join(', ')}.`;

const short = (value: number) => String(Number(value.toFixed(1)));

/** What stands on the sheet for one part, such as "28 g, 8%". */
export function sayPart(sheet: EcxSheet, part: EcxPart): string {
  if (part === 'primary') return sheet.primary === null ? '' : plural(sheet.primary, 'bean');
  if (part === 'secondary') {
    const grams = sheet.secondaryGrams;
    return grams === null ? '' : `${short(grams)} g, ${short(secondaryShare(grams))}%`;
  }
  return ECX_STEPS[part].find(({ id }) => id === sheet[part])?.name ?? '';
}

const sayProblem = (problem: ExportProblem, { moisture, screen14 }: EcxSheet) =>
  ({
    wet: `The moisture is ${moisture}%. The ECX allows at most 11.5% for export.`,
    small: `Only ${screen14}% of the weight stays on screen 14. The ECX asks for at least 85%.`,
  })[problem];

/** What the ECX would not take for export. */
export const ecxProblems = (sheet: EcxSheet, { problems }: EcxResult) =>
  problems.map((problem) => sayProblem(problem, sheet));

/** What else the lab should know about a sheet. */
export const ecxNotes = ({ remarks }: EcxSheet, { grade, isForSpecialty }: EcxResult) =>
  [
    isForSpecialty ? 'It can go on to the specialty assessment of the ECX.' : '',
    grade === '2' && !isForSpecialty
      ? 'Grade 2 needs more than 45 points in the cup for the specialty assessment.'
      : '',
    remarks,
  ].filter(Boolean);
