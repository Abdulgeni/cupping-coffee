import {
  type Roast,
  type RoastProblem,
  RoastProblemSchema,
  RoastSchema,
  type SampleRoast,
} from '@addis/contracts';
import { minutesOf } from './roast-words';

/** The form exactly as it is typed, and the timer. */
export type RoastDraft = {
  /** When the beans went in, for a timer that runs. */
  startedAt: number | null;
  /** The time of this device, like 2026-12-26T14:05. */
  roastedAt: string;
  time: string;
  firstCrack: string;
  greenGrams: string;
  roastedGrams: string;
  color: string;
  problems: RoastProblem[];
  remarks: string;
};

export const EMPTY_ROAST: RoastDraft = {
  startedAt: null,
  roastedAt: '',
  time: '',
  firstCrack: '',
  greenGrams: '',
  roastedGrams: '',
  color: '',
  problems: [],
  remarks: '',
};

/** What a field for a date and a time wants. */
export function localTime(time: number): string {
  const here = new Date(time);
  return new Date(time - here.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export const roastDraftOf = ({ roast, roastedAt }: SampleRoast): RoastDraft => ({
  startedAt: null,
  roastedAt: localTime(Date.parse(roastedAt)),
  time: roast.seconds === null ? '' : minutesOf(roast.seconds),
  firstCrack: roast.firstCrack === null ? '' : minutesOf(roast.firstCrack),
  greenGrams: String(roast.greenGrams ?? ''),
  roastedGrams: String(roast.roastedGrams ?? ''),
  color: String(roast.color ?? ''),
  problems: roast.problems,
  remarks: roast.remarks,
});

/** 9:30 is 570 seconds, and 9 is nine minutes. NaN for anything else. */
export function secondsOf(text: string): number {
  const found = /^(\d{1,2})(?:[:.](\d{2}))?$/.exec(text.trim());
  const seconds = Number(found?.[2] ?? 0);
  return found && seconds < 60 ? Number(found[1]) * 60 + seconds : Number.NaN;
}

const orNull = (text: string, read: (text: string) => number) =>
  text.trim() === '' ? null : read(text);
const numberOf = (text: string) => Number(text.trim().replace(',', '.'));

/** What the server gets, or what is wrong in words. */
export function readRoast(
  draft: RoastDraft,
  now: number,
): { ago: number; roast: Roast } | { problem: string } {
  const roastedAt = new Date(draft.roastedAt).getTime();
  if (Number.isNaN(roastedAt)) return { problem: 'Fill in when the beans came out.' };
  // The field has whole minutes, so a roast from right now can seem to be from the future.
  if (roastedAt - now > 60_000) return { problem: 'The beans cannot come out in the future.' };
  const read = RoastSchema.safeParse({
    greenGrams: orNull(draft.greenGrams, numberOf),
    roastedGrams: orNull(draft.roastedGrams, numberOf),
    seconds: orNull(draft.time, secondsOf),
    firstCrack: orNull(draft.firstCrack, secondsOf),
    color: orNull(draft.color, numberOf),
    problems: draft.problems,
    remarks: draft.remarks,
  });
  if (read.success) return { ago: Math.max(0, now - roastedAt), roast: read.data };
  const problems: Record<string, string> = {
    greenGrams: 'Check the green beans. The weight is a number from 10 to 5000 g.',
    roastedGrams:
      'Check the roasted beans. They have to be lighter than the green ones, so fill in both.',
    seconds: 'Check the roast time. Write it like 9:30.',
    firstCrack: 'Check the first crack. Write it like 7:45. It comes before the end of the roast.',
    color: 'Check the color. It is a number from 10 to 120 on the Agtron Gourmet scale.',
  };
  return {
    problem: problems[String(read.error.issues[0]?.path[0])] ?? 'Check the numbers.',
  };
}

const keyOf = (lotId: string) => `addis:roast:${lotId}`;

/** The timer has to go on when the page is closed by mistake. */
export function keepRoast(lotId: string, draft: RoastDraft | null) {
  try {
    if (draft) localStorage.setItem(keyOf(lotId), JSON.stringify(draft));
    else localStorage.removeItem(keyOf(lotId));
  } catch {
    // A private window. The form still works.
  }
}

export function keptRoast(lotId: string): RoastDraft | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(keyOf(lotId)) ?? 'null');
    if (typeof saved !== 'object' || saved === null) return null;
    const draft = { ...EMPTY_ROAST, ...saved };
    return { ...draft, problems: RoastProblemSchema.array().catch([]).parse(draft.problems) };
  } catch {
    return null;
  }
}
