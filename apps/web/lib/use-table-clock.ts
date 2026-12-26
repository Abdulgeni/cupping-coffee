'use client';

import {
  type CoffeeClock,
  coffeeClock,
  PouredSchema,
  type Recipe,
  type SessionDetail,
  SessionDetailSchema,
  type TableStep,
  tableStep,
} from '@addis/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { problem as describe, send } from './send';
import { serverNow, toServerTime } from './server-time';

const POLL_MS = 4000;

export type ClockCoffee = CoffeeClock & { id: string; code: string };
export type TableClock = {
  recipe: Recipe;
  coffees: ClockCoffee[];
  step: TableStep;
  /** Taps that the server does not know yet. */
  isWaiting: boolean;
  isRevealed: boolean;
  problem?: string;
  pour: (coffeeId: string) => void;
  undo: (coffeeId: string) => void;
};

/**
 * The clock of a table. A tap counts from the moment of the tap, also when the internet is
 * away for a while. Null for a session from before the recipes.
 */
export function useTableClock(session: SessionDetail, renderedAt: number): TableClock | null {
  const [table, setTable] = useState(session);
  const [now, setNow] = useState(renderedAt);
  const [taps, setTaps] = useState<ReadonlyMap<string, number>>(new Map());
  const [problem, setProblem] = useState<string>();
  const waiting = useRef(taps);
  // Goes up with every change here, so that an older answer never undoes it on the screen.
  const changes = useRef(0);
  const hasClock = session.recipe !== null;
  const path = `/v1/sessions/${session.id}`;

  const keep = useCallback((next: ReadonlyMap<string, number>) => {
    changes.current++;
    waiting.current = next;
    setTaps(next);
  }, []);
  const setPoured = useCallback((coffeeId: string, pouredAt: string | null) => {
    changes.current++;
    setTable((old) => ({
      ...old,
      coffees: old.coffees.map((c) => (c.id === coffeeId ? { ...c, pouredAt } : c)),
    }));
  }, []);

  /** One at a time: a second run beside the first would take back what just arrived. */
  const isBusy = useRef(false);
  const deliver = useCallback(async () => {
    if (isBusy.current) return;
    isBusy.current = true;
    try {
      for (;;) {
        const [tap] = waiting.current;
        if (!tap) return;
        const [coffeeId, tappedAt] = tap;
        const ago = Math.max(0, Date.now() - tappedAt);
        const answer = await send('POST', `${path}/coffees/${coffeeId}/pour`, { ago });
        if (!answer.ok && (answer.status === 0 || answer.status >= 500)) return;
        if (waiting.current.get(coffeeId) !== tappedAt) {
          // Taken back while it was on its way.
          await send('DELETE', `${path}/coffees/${coffeeId}/pour`);
          changes.current++;
          continue;
        }
        const poured = PouredSchema.safeParse(answer.ok ? answer.data : null);
        if (poured.success) setPoured(coffeeId, poured.data.pouredAt);
        else setProblem(describe(answer.ok ? 0 : answer.status, { 423: 'The scoring is closed.' }));
        const rest = new Map(waiting.current);
        rest.delete(coffeeId);
        keep(rest);
      }
    } finally {
      isBusy.current = false;
    }
  }, [keep, path, setPoured]);

  useEffect(() => {
    if (!hasClock) return;
    const look = async () => {
      if (document.visibilityState !== 'visible') return;
      if (waiting.current.size > 0) await deliver();
      const known = changes.current;
      const answer = await send('GET', path);
      const read = SessionDetailSchema.safeParse(answer.ok ? answer.data : null);
      if (read.success && known === changes.current) setTable(read.data);
    };
    const tick = setInterval(() => setNow(serverNow()), 250);
    const poll = setInterval(look, POLL_MS);
    look();
    return () => {
      clearInterval(tick);
      clearInterval(poll);
    };
  }, [deliver, hasClock, path]);

  const { recipe } = table;
  if (!recipe) return null;
  const times = table.coffees.map(({ id, code, pouredAt }) => {
    const tap = taps.get(id);
    return {
      id,
      code,
      pouredAt: pouredAt ? Date.parse(pouredAt) : tap === undefined ? null : toServerTime(tap),
    };
  });
  return {
    recipe,
    coffees: times.map(({ id, code, pouredAt }) => ({
      id,
      code,
      ...coffeeClock(recipe, pouredAt, now),
    })),
    step: tableStep(recipe, times, now),
    isWaiting: taps.size > 0,
    isRevealed: table.status === 'revealed',
    problem,
    pour: (coffeeId) => {
      setProblem(undefined);
      keep(new Map(waiting.current).set(coffeeId, Date.now()));
      deliver();
    },
    undo: async (coffeeId) => {
      setProblem(undefined);
      if (waiting.current.has(coffeeId)) {
        const rest = new Map(waiting.current);
        rest.delete(coffeeId);
        return keep(rest);
      }
      const answer = await send('DELETE', `${path}/coffees/${coffeeId}/pour`);
      if (answer.ok) setPoured(coffeeId, null);
      else setProblem(describe(answer.status, { 423: 'The scoring is closed.' }));
    },
  };
}
