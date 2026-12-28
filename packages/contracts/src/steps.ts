import { z } from 'zod';
import type { LotVerdict } from './decision.js';

/**
 * The way of a lot through the lab. The phone app has the same rules in
 * `lib/core/steps.dart`, and `test/steps.json` checks both.
 */

export const STEPS = [
  { id: 'grade', name: 'Green beans', todo: 'Grade the green beans', list: 'To grade' },
  { id: 'roast', name: 'Sample roast', todo: 'Roast a sample', list: 'To roast' },
  { id: 'cup', name: 'Blind cupping', todo: 'Cup it blind', list: 'To cup' },
  { id: 'decide', name: 'Decision', todo: 'Decide about it', list: 'To decide' },
] as const;
export const StepSchema = z.enum(['grade', 'roast', 'cup', 'decide', 'done']);
export type Step = z.infer<typeof StepSchema>;

export type Progress = {
  isGraded: boolean;
  isRoasted: boolean;
  /** Only a revealed table with a blind score counts. An open table must stay a secret. */
  isCupped: boolean;
  verdict: LotVerdict | null;
};

/** What a lot waits for. */
export function stepOf({ isGraded, isRoasted, isCupped, verdict }: Progress): Step {
  if (verdict === 'approved' || verdict === 'rejected') return 'done';
  // Somebody already cupped it, so a missing roast or grading does not hold it back.
  if (isCupped) return 'decide';
  if (!isGraded) return 'grade';
  return isRoasted ? 'cup' : 'roast';
}

export type StepMark = 'done' | 'next' | 'open';

/** One mark for each step, in the order of STEPS. */
export function marksOf(progress: Progress): StepMark[] {
  const next = stepOf(progress);
  const { isGraded, isRoasted, isCupped } = progress;
  const isDone = { grade: isGraded, roast: isRoasted, cup: isCupped, decide: next === 'done' };
  return STEPS.map(({ id }) => (isDone[id] ? 'done' : id === next ? 'next' : 'open'));
}
