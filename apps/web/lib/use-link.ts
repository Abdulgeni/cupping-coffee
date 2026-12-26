'use client';

import { useEffect, useState } from 'react';
import { problem, send } from './send';

type Link<T> =
  | { status: 'loading' }
  | { status: 'closed'; message: string }
  | { status: 'open'; token: string; found: T };

/** Asks the API what the secret link in the address bar is for. */
export function useLink<T>(
  path: string,
  schema: { safeParse: (data: unknown) => { success: true; data: T } | { success: false } },
): Link<T> {
  const [link, setLink] = useState<Link<T>>({ status: 'loading' });
  useEffect(() => {
    // The secret sits after the # sign, so it never reaches a server log.
    const token = window.location.hash.slice(1);
    send('POST', path, { token }).then((answer) => {
      const found = schema.safeParse(answer.ok ? answer.data : null);
      if (found.success) return setLink({ status: 'open', token, found: found.data });
      setLink({ status: 'closed', message: linkProblem(answer.ok ? 0 : answer.status, true) });
    });
  }, [path, schema]);
  return link;
}

/** An address without a proper secret in it is as good as a link that was used. */
export function linkProblem(status: number, isLooking = false): string {
  const old = 'This link was used, cancelled or is too old. Ask your lab admin for a new one.';
  return problem(status, isLooking ? { 400: old, 410: old } : { 410: old });
}
