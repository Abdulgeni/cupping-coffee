import {
  development,
  problemNames,
  REST,
  type Roast,
  restHours,
  restOf,
  type SampleRoast,
  weightLoss,
} from '@addis/contracts';
import { plural } from './words';

const DAY = 24 * 60 * 60_000;

const moment = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Africa/Addis_Ababa',
});
/** 26 December, 22:05 */
export const momentOf = (time: number) => {
  const part = Object.fromEntries(
    moment.formatToParts(time).map(({ type, value }) => [type, value]),
  );
  return `${part.day} ${part.month}, ${part.hour}:${part.minute}`;
};

export type SampleState = 'bad' | 'fresh' | 'ready' | 'old';
/** Whether a sample can go on a table now. */
export function judgeSample({ roast, roastedAt }: SampleRoast, now: number) {
  const roasted = Date.parse(roastedAt);
  const state: SampleState = roast.problems.length > 0 ? 'bad' : restOf(roasted, now);
  const best = momentOf(roasted + REST.until);
  const words: Record<SampleState, [string, string]> = {
    bad: [
      'Do not cup this roast',
      `It is ${problemNames(roast.problems)}. The SCA asks to roast the sample again.`,
    ],
    fresh: ['Still resting', `It is ready from ${momentOf(roasted + REST.from)} until ${best}.`],
    ready: ['Ready to cup', `Cup it before ${best}.`],
    old: [
      'Past 24 hours',
      now - roasted > 7 * DAY
        ? 'Roast a fresh sample before the next table.'
        : `It was ready until ${best}. Roast a fresh sample, or the report will name the longer rest.`,
    ],
  };
  const [title, text] = words[state];
  return { state, title, text };
}

/** For a small line: Roasted 26 December, 14:05, 19 hours ago. */
export const sayRoasted = ({ roastedAt }: SampleRoast, now: number) => {
  const roasted = Date.parse(roastedAt);
  const hours = restHours(roasted, now);
  const ago =
    hours >= 48 ? plural(Math.floor(hours / 24), 'day') : hours > 0 ? plural(hours, 'hour') : '';
  return `Roasted ${momentOf(roasted)}${ago ? `, ${ago} ago` : ', just now'}`;
};

/** 9:30 */
export const minutesOf = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, '0')}`;

const percent = (part: number) => `${(part * 100).toFixed(1)}%`;

/** Everything that is known about a roast. Unknown things are left out. */
export function roastFacts(roast: Roast): [string, string][] {
  const loss = weightLoss(roast);
  const after = development(roast);
  const facts: [string, string][] = [
    ['Roast time', roast.seconds === null ? '' : `${minutesOf(roast.seconds)} minutes`],
    ['First crack', roast.firstCrack === null ? '' : `at ${minutesOf(roast.firstCrack)}`],
    ['After first crack', after === null ? '' : `${percent(after)} of the time`],
    ['Weight', roast.greenGrams === null ? '' : `${roast.greenGrams} g of green beans`],
    ['Weight loss', loss === null ? '' : percent(loss)],
  ];
  return facts.filter(([, value]) => value);
}
