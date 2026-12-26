import { learnTime } from './server-time';

export type Answer = { ok: true; data: unknown } | { ok: false; status: number };

/** Sends JSON to the API. Status 0 means that the server did not answer. */
export async function send(method: string, path: string, body?: unknown): Promise<Answer> {
  const askedAt = Date.now();
  try {
    const response = await fetch(`/api${path}`, {
      method,
      ...(body === undefined
        ? {}
        : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(20_000),
    });
    learnTime(response.headers.get('date'), askedAt, Date.now());
    if (!response.ok) return { ok: false, status: response.status };
    const text = await response.text();
    return { ok: true, data: text ? JSON.parse(text) : null };
  } catch {
    return { ok: false, status: 0 };
  }
}

export function problem(status: number, known: Record<number, string> = {}): string {
  if (known[status]) return known[status];
  if (status === 429) return 'Too many tries. Wait one minute, then try again.';
  if (status === 0 || status >= 500) return 'The server did not answer. Try again in a moment.';
  return 'That did not work. Check what you typed, then try again.';
}
