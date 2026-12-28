import { describe, expect, it } from 'vitest';
import { isDue, NewSessionSchema, seedOfCode, tagsFor } from '../src/index.js';
import cases from './tables.json' with { type: 'json' };

describe('a table', () => {
  it.each(cases.due)('that is held at $heldAt waits today: $is', ({ heldAt, is }) => {
    expect(isDue(heldAt, Date.parse(cases.now))).toBe(is);
  });

  it.each(cases.seeds)('draws the bowl of $code', ({ code, seed }) => {
    expect(seedOfCode(code)).toBe(seed);
  });

  it('has tags that never look like its codes', () => {
    expect(tagsFor('digits', 3)).toEqual(['A', 'B', 'C']);
    expect(tagsFor('letters', 2)).toEqual(['A', 'B']);
    expect(tagsFor('alphabet', 3)).toEqual(['1', '2', '3']);
    expect(tagsFor('count', 2)).toEqual(['A', 'B']);
  });

  it('is blind and for now when an older phone app sets it', () => {
    const old = {
      name: 'Morning',
      protocolId: 'cva-affective',
      coffees: [{ lotId: 'a' }],
      cupperIds: ['b'],
    };
    expect(NewSessionSchema.parse(old)).toMatchObject({
      kind: 'blind',
      codes: 'digits',
      category: null,
      heldAt: null,
      helperId: null,
    });
    const isFine = (change: object) => NewSessionSchema.safeParse({ ...old, ...change }).success;
    expect(isFine({ kind: 'double' })).toBe(false);
    expect(isFine({ kind: 'double', helperId: 'c' })).toBe(true);
    expect(isFine({ kind: 'open', helperId: 'c' })).toBe(false);
  });
});
