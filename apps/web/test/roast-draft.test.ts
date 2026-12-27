import type { SampleRoast } from '@addis/contracts';
import { describe, expect, it } from 'vitest';
import { EMPTY_ROAST, localTime, readRoast, roastDraftOf, secondsOf } from '../lib/roast-draft';
import { judgeSample, sayRoasted } from '../lib/roast-words';

const NOW = Date.UTC(2026, 11, 26, 9, 0);
const HOUR = 60 * 60_000;
const read = (part: object) =>
  readRoast({ ...EMPTY_ROAST, roastedAt: localTime(NOW), ...part }, NOW);
const sampleOf = (hours: number, problems: SampleRoast['roast']['problems'] = []): SampleRoast => ({
  id: 'r1',
  roastedAt: new Date(NOW - hours * HOUR).toISOString(),
  roastedBy: null,
  roast: {
    greenGrams: null,
    roastedGrams: null,
    seconds: null,
    firstCrack: null,
    color: null,
    problems,
    remarks: '',
  },
});

describe('a roast that is typed', () => {
  it('reads minutes and seconds', () => {
    expect(['9:30', '9.30', '9', '12:05'].map(secondsOf)).toEqual([570, 570, 540, 725]);
    expect(['9:75', 'nine', '9:3', ''].map(secondsOf)).toEqual(Array(4).fill(Number.NaN));
  });

  it('comes back the same when it is completed later', () => {
    const result = read({
      roastedAt: localTime(NOW - 5 * HOUR),
      time: '9:30',
      firstCrack: '7:45',
      greenGrams: '100',
      roastedGrams: '86,5',
      problems: ['baked'],
    });
    if ('problem' in result) throw new Error(result.problem);
    expect(result.ago).toBe(5 * HOUR);
    expect(result.roast).toMatchObject({ seconds: 570, firstCrack: 465, roastedGrams: 86.5 });
    const saved = { ...sampleOf(5), roast: result.roast };
    expect(readRoast(roastDraftOf(saved), NOW)).toEqual(result);
  });

  it('says what is wrong', () => {
    const problems = [
      read({ roastedAt: '' }),
      read({ roastedAt: localTime(NOW + HOUR) }),
      read({ time: '9:30', firstCrack: '9:45' }),
      read({ firstCrack: '7:45' }),
      read({ greenGrams: '86', roastedGrams: '100' }),
      read({ color: 'brown' }),
    ].map((result) => ('problem' in result ? result.problem.split('.')[0] : 'fine'));
    expect(problems).toEqual([
      'Fill in when the beans came out',
      'The beans cannot come out in the future',
      'Check the first crack',
      'Check the first crack',
      'Check the roasted beans',
      'Check the color',
    ]);
  });
});

it('says whether a sample can go on the table', () => {
  const said = [2, 8, 24, 25, 24 * 30].map((hours) => judgeSample(sampleOf(hours), NOW).title);
  expect(said).toEqual([
    'Still resting',
    'Ready to cup',
    'Ready to cup',
    'Past 24 hours',
    'Past 24 hours',
  ]);
  expect(judgeSample(sampleOf(10, ['burnt']), NOW).title).toBe('Do not cup this roast');
  // 9:00 in UTC is 12:00 in Addis Ababa.
  expect(judgeSample(sampleOf(2), NOW).text).toBe(
    'It is ready from 26 December, 18:00 until 27 December, 10:00.',
  );
  expect(sayRoasted(sampleOf(19), NOW)).toBe('Roasted 25 December, 17:00, 19 hours ago');
});
