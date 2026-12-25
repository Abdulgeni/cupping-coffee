import type { CoffeeIdentity, SessionResults } from '@addis/contracts';
import type { Sheet } from '@addis/protocols';

type Coffee = CoffeeIdentity & { id: string; code: string };
type Cupper = SessionResults['cuppers'][number];
type LockedScore = {
  coffeeId: string;
  cupperId: string;
  total: number;
  notes: string[];
  sheet: Sheet;
};

const mean = (values: number[]) =>
  values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length;

function profileOf(sheets: Sheet[]): Record<string, number> {
  const ids = Object.keys(sheets[0]?.ratings ?? {});
  return Object.fromEntries(
    ids.flatMap((id) => {
      const average = mean(sheets.flatMap((sheet) => sheet.ratings[id] ?? []));
      return average === null ? [] : [[id, average]];
    }),
  );
}

function countCups(sheets: Sheet[]) {
  const cups = sheets.flatMap((sheet) => sheet.cups);
  const clean = cups.filter((cup) => cup.mark === 'same' && cup.failed.length === 0);
  return { clean: clean.length, total: cups.length };
}

/** Best coffee first. Only blind scores count, and unscored coffees go last. */
export function rankCoffees(
  coffees: Coffee[],
  cuppers: Cupper[],
  scores: LockedScore[],
): SessionResults {
  const blind = new Set(cuppers.filter((cupper) => cupper.isBlind).map((cupper) => cupper.id));
  const ranked = coffees.map(({ id, code, name, origin, process }) => {
    const own = cuppers.flatMap((cupper) =>
      scores.filter((score) => score.coffeeId === id && score.cupperId === cupper.id),
    );
    const counted = own.filter((score) => blind.has(score.cupperId));
    const sheets = counted.map((score) => score.sheet);
    const counts = new Map<string, number>();
    for (const note of counted.flatMap((score) => score.notes)) {
      counts.set(note, (counts.get(note) ?? 0) + 1);
    }
    return {
      id,
      code,
      identity: { name, origin, process },
      average: mean(counted.map((score) => score.total)),
      notes: [...counts]
        .map(([note, count]) => ({ id: note, count }))
        .toSorted((a, b) => b.count - a.count || a.id.localeCompare(b.id)),
      profile: profileOf(sheets),
      cups: countCups(sheets),
      scores: own.map(({ cupperId, total, sheet }) => ({
        cupperId,
        total,
        ratings: sheet.ratings,
      })),
    };
  });
  return {
    coffees: ranked.toSorted(
      (a, b) => (b.average ?? -1) - (a.average ?? -1) || a.code.localeCompare(b.code),
    ),
    cuppers,
  };
}
