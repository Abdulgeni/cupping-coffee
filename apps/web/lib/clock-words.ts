import { type CoffeeClock, describeRecipe, minutes, type TableStep } from '@addis/contracts';
import type { ClockCoffee, TableClock } from './use-table-clock';

/** "390 and 598". Four codes or more would fill the screen, and the bowls show them too. */
const codesOf = (coffees: ClockCoffee[], ids: string[]) => {
  if (ids.length > 3)
    return ids.length === coffees.length ? 'all coffees' : `${ids.length} coffees`;
  const codes = coffees.filter((coffee) => ids.includes(coffee.id)).map((coffee) => coffee.code);
  return codes.length > 1 ? `${codes.slice(0, -1).join(', ')} and ${codes.at(-1)}` : codes[0];
};

/** The big words on the clock, and what to know about them. */
export function sayStep({
  recipe,
  coffees,
  step,
}: Pick<TableClock, 'recipe' | 'coffees' | 'step'>): {
  big: string;
  small: string;
} {
  const codes = codesOf(coffees, step.ids) ?? '';
  const words: Record<TableStep['what'], [string, string]> = {
    smell: ['Smell the dry coffee', `Then pour. ${describeRecipe(recipe)}.`],
    pour: [`Pour ${codes}`, nextBreak(coffees) ?? `${describeRecipe(recipe)}.`],
    break: [`Break ${codes}`, 'Push the crust back three times, and smell it as it opens.'],
    waitToBreak: [minutes(step.left, true), `Then break ${codes}.`],
    waitToTaste: [minutes(step.left, true), `Skim the bowls. Then taste ${codes}.`],
    taste: [`Taste ${codes}`, 'Go around again while the bowls cool. The taste changes.'],
    cold: ['The bowls are cold', 'Finish your sheets.'],
  };
  const [big, small] = words[step.what];
  return { big, small };
}

function nextBreak(coffees: ClockCoffee[]) {
  const [next] = coffees
    .filter((coffee) => coffee.stage === 'steeping')
    .toSorted((a, b) => a.left - b.left);
  return next && `Break ${next.code} in ${minutes(next.left, true)}.`;
}

/** What to do with one coffee, in a few words. */
export function sayStage({ stage, elapsed, left }: CoffeeClock): string {
  switch (stage) {
    case 'dry':
      return 'Smell it dry';
    case 'steeping':
      return `Break in ${minutes(left, true)}`;
    case 'breaking':
      return 'Break it now';
    case 'cooling':
      return `Taste in ${minutes(left, true)}`;
    case 'tasting':
      return `Taste, ${minutes(elapsed)}`;
    case 'cold':
      return 'Cold';
  }
}

/** The line on the sheet of one cupper. Another coffee comes first when its crust is due. */
export function guide(clock: Pick<TableClock, 'coffees'>, coffeeId: string): string {
  const mine = clock.coffees.find((coffee) => coffee.id === coffeeId);
  if (!mine) return '';
  const due = clock.coffees.filter((coffee) => coffee.stage === 'breaking');
  if (due.length > 0 && mine.stage !== 'breaking') {
    return `Break ${codesOf(
      clock.coffees,
      due.map((coffee) => coffee.id),
    )} now`;
  }
  return sayStage(mine);
}
