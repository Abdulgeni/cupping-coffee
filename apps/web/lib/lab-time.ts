/** The lab is in Addis Ababa, which is three hours ahead of UTC and has no summer time. */
const AHEAD = 3 * 60 * 60 * 1000;

/** What a date field shows, whatever clock the computer has. */
export const toLabTime = (iso: string) =>
  new Date(Date.parse(iso) + AHEAD).toISOString().slice(0, 16);

/** Null when nothing was chosen. */
export function fromLabTime(local: string): string | null {
  const time = Date.parse(`${local.slice(0, 16)}:00.000+03:00`);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}
