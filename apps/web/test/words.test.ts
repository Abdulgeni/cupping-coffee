import type { Lot } from '@addis/contracts';
import { expect, it } from 'vitest';
import { describeLot, harvestOf, lotFacts, stockOf } from '../lib/words';

const lot: Lot = {
  id: 'a1b2c3',
  name: 'Kochere',
  region: '',
  place: 'Kochere, Hafursa',
  station: '',
  process: 'washed',
  variety: '',
  altitudeFrom: null,
  altitudeTo: null,
  harvest: 2026,
  grade: null,
  bags: 1200,
  bagKg: 60,
  moisture: null,
  reference: '',
  remarks: '',
  createdAt: '2026-12-26T06:00:00.000Z',
  isAway: false,
};

it('leaves out what nobody knows yet', () => {
  expect(describeLot(lot)).toBe('Washed, Kochere, Hafursa, 2026/27');
  expect(lotFacts(lot).map(([name]) => name)).toEqual([
    'Woreda and kebele',
    'Process',
    'Harvest',
    'In the store',
  ]);
});

it('counts the kilos of the bags', () => {
  expect(stockOf(lot)).toBe('1,200 bags, 72,000 kg');
  expect(stockOf({ ...lot, bags: null })).toBe('');
});

it('knows that a harvest runs into the next year', () => {
  expect(harvestOf(new Date('2026-12-26'))).toBe(2026);
  expect(harvestOf(new Date('2027-03-01'))).toBe(2026);
});
