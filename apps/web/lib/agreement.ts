import { type CupperAgreement, MIN_SHARED_COFFEES } from '@addis/contracts';
import { plural } from './words';

const points = (value: number) =>
  `${value.toFixed(1)} ${value.toFixed(1) === '1.0' ? 'point' : 'points'}`;

/** Says in words where a cupper stands. It never says who is right. */
export function describeLean({ lean, coffees }: CupperAgreement): string {
  if (lean === null) {
    return `Needs ${plural(MIN_SHARED_COFFEES - coffees, 'more shared coffee')}`;
  }
  // Half a point is less than one step on one rating.
  if (Math.abs(lean) < 0.5) return 'In line with the others';
  return `Scores ${points(Math.abs(lean))} ${lean > 0 ? 'higher' : 'lower'}`;
}

/** The same scale for everyone, at least 5 points to each side. */
export const reachOf = (cuppers: CupperAgreement[]) =>
  Math.max(5, ...cuppers.map((cupper) => Math.ceil(Math.abs(cupper.lean ?? 0))));
