/** Only a page of this site. Anything else could send people to a fake login page. */
export function safePath(path: string | null | undefined): string {
  if (!path?.startsWith('/')) return '/';
  const base = 'http://site.invalid';
  try {
    const url = new URL(path, base);
    return url.origin === base ? `${url.pathname}${url.search}${url.hash}` : '/';
  } catch {
    return '/';
  }
}
