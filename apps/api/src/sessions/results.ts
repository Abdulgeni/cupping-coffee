import type { CoffeeIdentity, SessionResults } from '@addis/contracts';

type Coffee = CoffeeIdentity & { id: string; code: string };
type Cupper = SessionResults['cuppers'][number];
type LockedScore = { coffeeId: string; cupperId: string; total: number; notes: string[] };

const mean = (values: number[]) =>
  values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length;

/** Best coffee first. Only blind scores count, and unscored coffees go last. */
export function rankCoffees(
  coffees: Coffee[],
  cuppers: Cupper[],
  scores: LockedScore[],
): SessionResults {
  const blind = new Set(cuppers.filter((cupper) => cupper.isBlind).map((cupper) => cupper.id));
  const ranked = coffees.map(({ id, code, name, origin, process }) => {
    const own = scores.filter((score) => score.coffeeId === id);
    const counts = new Map<string, number>();
    for (const note of own.flatMap((score) => score.notes)) {
      counts.set(note, (counts.get(note) ?? 0) + 1);
    }
    return {
      id,
      code,
      identity: { name, origin, process },
      average: mean(own.filter((score) => blind.has(score.cupperId)).map((score) => score.total)),
      notes: [...counts]
        .map(([note, count]) => ({ id: note, count }))
        .toSorted((a, b) => b.count - a.count || a.id.localeCompare(b.id)),
      scores: own.map(({ cupperId, total }) => ({ cupperId, total })),
    };
  });
  return {
    coffees: ranked.toSorted(
      (a, b) => (b.average ?? -1) - (a.average ?? -1) || a.code.localeCompare(b.code),
    ),
    cuppers,
  };
}
