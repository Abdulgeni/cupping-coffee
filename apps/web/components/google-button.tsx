'use client';

import { useState } from 'react';
import { problem, send } from '@/lib/send';

export function GoogleButton({ next }: { next: string }) {
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  const go = async () => {
    setState({ busy: true });
    const answer = await send('POST', '/auth/sign-in/social', {
      provider: 'google',
      callbackURL: next,
      errorCallbackURL: '/sign-in',
    });
    const url = answer.ok ? (answer.data as { url?: string } | null)?.url : undefined;
    if (url?.startsWith('https://accounts.google.com/')) window.location.assign(url);
    else setState({ busy: false, error: problem(answer.ok ? 0 : answer.status) });
  };
  return (
    <>
      <button type="button" className="button outline" disabled={state.busy} onClick={go}>
        {state.busy ? 'Opening Google\u2026' : 'Continue with Google'}
      </button>
      {state.error && (
        <p className="problem" role="alert">
          {state.error}
        </p>
      )}
    </>
  );
}
