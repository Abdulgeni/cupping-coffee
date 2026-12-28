import {
  altitudeName,
  gradeName,
  harvestName,
  type Lot,
  type Process,
  type Role,
} from '@addis/contracts';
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

/** The few words that tell one lot from another. */
export const describeLot = (lot: Lot) =>
  [
    PROCESSES[lot.process],
    lot.region || lot.place,
    lot.harvest === null ? '' : harvestName(lot.harvest),
    lot.grade === null ? '' : gradeName(lot.grade),
  ]
    .filter(Boolean)
    .join(', ');

const amount = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });
export const litersOf = (milliliters: number) => amount.format(Math.ceil(milliliters / 100) / 10);
export const stockOf = ({ bags, bagKg }: Lot) =>
  bags === null ? '' : `${amount.format(bags)} bags, ${amount.format(bags * bagKg)} kg`;

/** Everything that is known about a lot. Unknown things are left out. */
export const lotFacts = (lot: Lot): [string, string][] =>
  (
    [
      ['Station or farm', lot.station],
      ['Region', lot.region],
      ['Woreda and kebele', lot.place],
      ['Altitude', lot.altitudeFrom === null ? '' : altitudeName(lot.altitudeFrom, lot.altitudeTo)],
      ['Variety', lot.variety],
      ['Process', PROCESSES[lot.process]],
      ['Harvest', lot.harvest === null ? '' : harvestName(lot.harvest)],
      ['Grade', lot.grade === null ? '' : gradeName(lot.grade)],
      ['In the store', stockOf(lot)],
      ['Moisture', lot.moisture === null ? '' : `${amount.format(lot.moisture)}%`],
      ['Lot number', lot.reference],
      ['Remarks', lot.remarks],
    ] satisfies [string, string][]
  ).filter(([, value]) => value !== '');

/** The picking starts around October, so in March it is still the harvest of last year. */
export const harvestOf = (date: Date) => date.getUTCFullYear() - (date.getUTCMonth() < 9 ? 1 : 0);

/** Gives every lot its own bowl drawing. */
export const seedOf = (lotId: string) => Number.parseInt(lotId.slice(0, 6), 16) || 1;

export const noteNames = (ids: readonly string[]) =>
  ids.map((id) => findNote(id)?.name ?? id).join(', ');

const day = new Intl.DateTimeFormat('en-GB', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'Africa/Addis_Ababa',
});
export const dayOf = (iso: string) => day.format(new Date(iso));

const longDay = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Africa/Addis_Ababa',
});
export const dateOf = (iso: string) => longDay.format(new Date(iso));

const moment = new Intl.DateTimeFormat('en-GB', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Africa/Addis_Ababa',
});
/** Monday 4 January at 09:00 */
export const momentOf = (iso: string) => moment.format(new Date(iso));

const hour = new Intl.DateTimeFormat('en-GB', {
  hour: 'numeric',
  hourCycle: 'h23',
  timeZone: 'Africa/Addis_Ababa',
});
/** By the clock of the lab in Addis Ababa. */
export function greetingAt(time: Date) {
  const now = Number(hour.format(time));
  if (now >= 5 && now < 12) return 'Good morning';
  return now >= 12 && now < 18 ? 'Good afternoon' : 'Good evening';
}

export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

export const roleName = (role: Role) => ROLES[role].split(':')[0] ?? role;
export const ROLES: Record<Role, string> = {
  cupper: 'Cupper: scores coffees',
  judge: 'Judge: runs sessions',
  admin: 'Admin: also manages the team',
};
