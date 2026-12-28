'use client';

import { GuestTableSchema } from '@addis/contracts';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { problem, send } from '@/lib/send';

/**
 * Takes the secret from after the # sign, hands it to the API once, and takes it out of the
 * address bar. The API answers with a cookie that scripts cannot read.
 */
export function GuestEntry() {
  const router = useRouter();
  const [error, setError] = useState<string>();
  useEffect(() => {
    const token = window.location.hash.slice(1);
    if (!token) {
      setError('This page needs the whole link. Ask the host to send it again.');
      return;
    }
    let isGone = false;
    void send('POST', '/v1/guest', { token }).then((answer) => {
      if (isGone) return;
      if (!answer.ok) {
        const known = { 404: 'This link does not work anymore. Ask the host for a new one.' };
        setError(problem(answer.status, known));
        return;
      }
      GuestTableSchema.parse(answer.data);
      window.history.replaceState(null, '', '/guest');
      router.refresh();
    });
    return () => {
      isGone = true;
    };
  }, [router]);
  return error ? (
    <>
      <h1>This link does not open</h1>
      <p className="problem" role="alert">
        {error}
      </p>
    </>
  ) : (
    <>
      <h1>Opening your table</h1>
      <p aria-live="polite">One moment{'\u2026'}</p>
    </>
  );
}

/** Takes the cookie away on a shared computer. The link itself still works. */
export function LeaveTable() {
  const router = useRouter();
  const [isBusy, setBusy] = useState(false);
  const leave = async () => {
    setBusy(true);
    await send('DELETE', '/v1/guest');
    router.replace('/');
  };
  return (
    <button type="button" className="link leave-table" disabled={isBusy} onClick={leave}>
      Leave this table on this computer
    </button>
  );
}
