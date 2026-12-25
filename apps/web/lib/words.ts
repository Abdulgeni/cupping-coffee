import type { Process } from '@addis/contracts';
import { findNote } from '@addis/protocols';

export const PROCESSES: Record<Process, string> = {
  washed: 'Washed',
  natural: 'Natural',
  honey: 'Honey',
  anaerobic: 'Anaerobic',
  other: 'Other process',
};

export const describeCoffee = (coffee: { origin: string; process: Process }) =>
  [PROCESSES[coffee.process], coffee.origin].filter(Boolean).join(', ');

export const noteNames = (ids: readonly string[]) =>
  ids.map((id) => findNote(id)?.name ?? id).join(', ');

const day = new Intl.DateTimeFormat('en-GB', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'Africa/Addis_Ababa',
});
export const dayOf = (iso: string) => day.format(new Date(iso));

export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;
