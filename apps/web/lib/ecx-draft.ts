import {
  ECX_STEPS,
  type EcxChoice,
  type EcxKind,
  type EcxSheet,
  EcxSheetSchema,
  fromGreen,
  kindOf,
  type LotDetail,
} from '@addis/contracts';

export const ECX_CHOICES = Object.keys(ECX_STEPS) as EcxChoice[];

/** The form exactly as it is typed. */
export type EcxDraft = Record<
  EcxChoice | 'primary' | 'secondaryGrams' | 'moisture' | 'screen14' | 'remarks',
  string
> & { kind: EcxKind | '' };

const EMPTY_DRAFT: EcxDraft = {
  kind: '',
  primary: '',
  secondaryGrams: '',
  shape: '',
  color: '',
  odor: '',
  cleanness: '',
  acidity: '',
  body: '',
  flavor: '',
  moisture: '',
  screen14: '',
  remarks: '',
};

/** A new sheet starts with what the grading of the green beans found already. */
export function freshDraft({ process, gradings }: Pick<LotDetail, 'process' | 'gradings'>) {
  const green = gradings[0]?.green;
  const known = green ? fromGreen(green) : { primary: null, moisture: null, screen14: null };
  return {
    ...EMPTY_DRAFT,
    kind: kindOf(process) ?? '',
    primary: String(known.primary ?? ''),
    moisture: String(known.moisture ?? ''),
    screen14: String(known.screen14 ?? ''),
  } satisfies EcxDraft;
}

export const draftOf = (sheet: EcxSheet): EcxDraft => ({
  ...EMPTY_DRAFT,
  ...Object.fromEntries(Object.entries(sheet).map(([key, value]) => [key, String(value ?? '')])),
});

const numberOf = (text: string) =>
  text.trim() === '' ? null : Number(text.trim().replace(',', '.'));

const PROBLEMS: Record<string, string> = {
  primary: 'the primary defects. It has to be a whole number of beans',
  secondaryGrams: 'the weight of the secondary defects. It has to be a number from 0 to 350',
  moisture: 'the moisture. It has to be a number from 0 to 40',
  screen14: 'the part on screen 14. It has to be a number from 0 to 100',
};

/** What the server gets, or what is wrong in words. */
export function readDraft(draft: EcxDraft): { sheet: EcxSheet } | { problem: string } {
  if (draft.kind === '') return { problem: 'Choose washed or natural.' };
  const choices = Object.fromEntries(
    ECX_CHOICES.map((part) => {
      // The ECX does not judge these for natural coffee.
      const isLeftOut = draft.kind === 'unwashed' && (part === 'shape' || part === 'color');
      return [part, isLeftOut ? null : draft[part] || null];
    }),
  );
  const read = EcxSheetSchema.safeParse({
    ...choices,
    kind: draft.kind,
    primary: numberOf(draft.primary),
    secondaryGrams: numberOf(draft.secondaryGrams),
    moisture: numberOf(draft.moisture),
    screen14: numberOf(draft.screen14),
    remarks: draft.remarks,
  });
  if (read.success) return { sheet: read.data };
  const wrong = String(read.error.issues[0]?.path[0]);
  return { problem: `Check ${PROBLEMS[wrong] ?? 'the sheet'}.` };
}

const keyOf = (lotId: string, from = 'new') => `addis:ecx:${lotId}:${from}`;

/** The raw beans and the cup can be a day apart, so a page that closes must not lose them. */
export function keepDraft(lotId: string, from: string | undefined, draft: EcxDraft | null) {
  try {
    if (draft) localStorage.setItem(keyOf(lotId, from), JSON.stringify(draft));
    else localStorage.removeItem(keyOf(lotId, from));
  } catch {
    // A private window. The form still works.
  }
}

export function keptDraft(lotId: string, from: string | undefined): EcxDraft | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(keyOf(lotId, from)) ?? 'null');
    if (typeof saved !== 'object' || saved === null) return null;
    return { ...EMPTY_DRAFT, ...saved };
  } catch {
    return null;
  }
}
