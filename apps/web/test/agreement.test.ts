import { expect, it } from 'vitest';
import { describeLean, reachOf } from '../lib/agreement';

const cupper = (lean: number | null, coffees = 9) => ({
  id: 'a',
  name: 'Hanna',
  coffees,
  lean,
  distance: lean === null ? null : 2,
});

it('says who scores higher, lower or the same', () => {
  expect(describeLean(cupper(1.24))).toBe('Scores 1.2 points higher');
  expect(describeLean(cupper(-1))).toBe('Scores 1.0 point lower');
  expect(describeLean(cupper(-0.4))).toBe('In line with the others');
  expect(describeLean(cupper(null, 4))).toBe('Needs 1 more shared coffee');
});

it('makes room for the cupper who is furthest away', () => {
  expect(reachOf([cupper(null), cupper(1)])).toBe(5);
  expect(reachOf([cupper(-7.2), cupper(1)])).toBe(8);
});
