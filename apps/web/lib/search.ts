export type Search = Record<string, string | string[] | undefined>;

/** One word from the address. A name that stands there twice counts as nothing. */
export const one = (value: string | string[] | undefined) =>
  typeof value === 'string' ? value : '';
export const many = (value: string | string[] | undefined) =>
  value === undefined ? [] : [value].flat();

/** An address with only the words that say something. */
export function linkTo(path: string, words: Record<string, string>): string {
  const query = new URLSearchParams(Object.entries(words).filter(([, value]) => value !== ''));
  return query.size > 0 ? `${path}?${query}` : path;
}
