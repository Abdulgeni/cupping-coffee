import {
  COLORS,
  DEFECTS,
  type Green,
  GreenSchema,
  isWholeSample,
  SAMPLE_GRAMS,
  SCREENS,
} from '@addis/contracts';

/** The form exactly as it is typed. */
export type GreenDraft = {
  defects: Record<string, string>;
  screens: Record<string, string>;
  moisture: string;
  waterActivity: string;
  color: string;
  odor: '' | 'clean' | 'strange';
  remarks: string;
};

export const EMPTY_DRAFT: GreenDraft = {
  defects: {},
  screens: {},
  moisture: '',
  waterActivity: '',
  color: '',
  odor: '',
  remarks: '',
};

const textsOf = (numbers: Partial<Record<string, number>>) =>
  Object.fromEntries(Object.entries(numbers).map(([key, value]) => [key, String(value)]));

export const draftOf = (green: Green): GreenDraft => ({
  defects: textsOf(green.defects),
  screens: textsOf(green.screens),
  moisture: String(green.moisture ?? ''),
  waterActivity: String(green.waterActivity ?? ''),
  color: green.color ?? '',
  odor: green.isOdorClean === null ? '' : green.isOdorClean ? 'clean' : 'strange',
  remarks: green.remarks,
});

/** Zero for an empty field, and NaN for something that is not a number. */
const numberOf = (text = '') => Number(text.trim().replace(',', '.'));
const orNull = (text: string) => (text.trim() === '' ? null : numberOf(text));

/** Only what was found, because a missing defect means zero. */
const found = (ids: readonly string[], texts: Record<string, string>) =>
  Object.fromEntries(
    ids.map((id) => [id, numberOf(texts[id])] as const).filter(([, number]) => number !== 0),
  );

export const gramsOf = (draft: GreenDraft) =>
  SCREENS.reduce((total, screen) => total + (numberOf(draft.screens[screen]) || 0), 0);

/** What the server gets, or what is wrong in words. */
export function readDraft(draft: GreenDraft): { green: Green } | { problem: string } {
  const defects = found(
    DEFECTS.map((defect) => defect.id),
    draft.defects,
  );
  const wrong = DEFECTS.find(({ id }) => {
    const beans = defects[id] ?? 0;
    return !Number.isInteger(beans) || beans < 0 || beans > 3000;
  });
  if (wrong) return { problem: `Check the number for \u201c${wrong.name}\u201d.` };
  const grams = gramsOf(draft);
  if (grams > 0 && !isWholeSample(grams)) {
    return {
      problem: `The screens add up to ${Number(grams.toFixed(1))} g. They have to come to about ${SAMPLE_GRAMS} g, or stay empty.`,
    };
  }
  const read = GreenSchema.safeParse({
    defects,
    screens: found(SCREENS, draft.screens),
    moisture: orNull(draft.moisture),
    waterActivity: orNull(draft.waterActivity),
    color: COLORS.find(({ id }) => id === draft.color)?.id ?? null,
    isOdorClean: draft.odor === '' ? null : draft.odor === 'clean',
    remarks: draft.remarks,
  });
  if (read.success) return { green: read.data };
  const names: Record<string, string> = {
    screens: 'the grams on the screens',
    moisture: 'the moisture. It has to be a number from 0 to 40',
    waterActivity: 'the water activity. It has to be a number from 0 to 1',
  };
  return { problem: `Check ${names[String(read.error.issues[0]?.path[0])] ?? 'the numbers'}.` };
}

const keyOf = (lotId: string) => `addis:grade:${lotId}`;

/** Counting takes ten minutes, so a page that closes must not lose it. */
export function keepDraft(lotId: string, draft: GreenDraft | null) {
  try {
    if (draft) localStorage.setItem(keyOf(lotId), JSON.stringify(draft));
    else localStorage.removeItem(keyOf(lotId));
  } catch {
    // A private window. The form still works.
  }
}

export function keptDraft(lotId: string): GreenDraft | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(keyOf(lotId)) ?? 'null');
    if (typeof saved !== 'object' || saved === null) return null;
    return { ...EMPTY_DRAFT, ...saved };
  } catch {
    return null;
  }
}
