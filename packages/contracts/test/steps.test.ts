import { describe, expect, it } from 'vitest';
import {
  CompareQuerySchema,
  type Home,
  type LotVerdict,
  marksOf,
  stepOf,
  TableKindSchema,
  todosOf,
} from '../src/index.js';

import home from './home.json' with { type: 'json' };
import cases from './steps.json' with { type: 'json' };

describe('the way of a lot', () => {
  it.each(cases.lots)('$name', ({ is, verdict, step, marks }) => {
    const [isGraded = false, isRoasted = false, isCupped = false] = is;
    const lot = { isGraded, isRoasted, isCupped, verdict: verdict as LotVerdict | null };
    expect(stepOf(lot)).toBe(step);
    expect(marksOf(lot)).toEqual(marks);
  });
});

describe('what waits for somebody', () => {
  const screen: Home = {
    tables: home.tables.map((table) => ({
      ...table,
      kind: TableKindSchema.parse(table.kind),
      category: null,
      status: 'scoring',
      createdAt: '2026-12-28T08:00:00.000Z',
      coffees: 4,
    })),
    asks: home.asks,
    lots: {
      steps: { grade: 0, roast: 0, cup: 0, decide: 1, done: 0 },
      toDecide: home.toDecide.map((lot) => ({ ...lot, process: 'natural' })),
    },
    latest: [],
  };
  const said = (mayDecide: boolean) =>
    todosOf(screen, mayDecide, Date.parse(home.now)).map((todo) =>
      todo.kind === 'decide' ? `decide ${todo.lotId}` : `${todo.kind} ${todo.sessionId}`,
    );

  it('starts with the cups that get cold', () => expect(said(true)).toEqual(home.todos));
  it('asks only an admin to decide', () => expect(said(false)).toEqual(home.todos.slice(0, -1)));
});

it('compares two to four different lots', () => {
  const ids = (list: string) => CompareQuerySchema.safeParse({ ids: list }).data?.ids;
  expect(ids('a,b,a')).toEqual(['a', 'b']);
  expect([ids('a'), ids('a,a'), ids('a,b,c,d,e'), ids('')]).toEqual([
    undefined,
    undefined,
    undefined,
    undefined,
  ]);
});
