'use client';

import { SHARE_DAYS, ShareLinkSchema, type ShareState } from '@addis/contracts';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { problem, send } from '@/lib/send';
import { dateOf } from '@/lib/words';
import { SecretLink } from './secret-link';

type Props = { sessionId: string; coffeeId: string; state: ShareState };

/** A web page about this coffee for a buyer, who needs no account. */
export function ShareReport({ sessionId, coffeeId, state: { share, withScores } }: Props) {
  const router = useRouter();
  const [token, setToken] = useState<string>();
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });

  const ask = async (method: 'POST' | 'DELETE') => {
    setState({ busy: true });
    setToken(undefined);
    const answer = await send(method, `/v1/sessions/${sessionId}/coffees/${coffeeId}/share`);
    if (!answer.ok) return setState({ busy: false, error: problem(answer.status) });
    setState({ busy: false });
    if (answer.data) setToken(ShareLinkSchema.parse(answer.data).token);
    router.refresh();
  };

  return (
    <div className="share">
      <h2>For a buyer</h2>
      <p>
        A link to a page about this coffee. It names no cupper and no other coffee, and works for{' '}
        {SHARE_DAYS} days.
        {!withScores && ' It shows no scores: the CVA form needs the consent of the SCA first.'}
      </p>
      {share && !token && (
        <p>
          {share.madeBy} made a link. It works until {dateOf(share.expiresAt)}.
        </p>
      )}
      {token && (
        <SecretLink path="/report" token={token} label="The link for the buyer">
          Copy the link now, because it is shown only once.
        </SecretLink>
      )}
      <div className="share-buttons">
        <button
          type="button"
          className="button outline"
          disabled={state.busy}
          onClick={() => ask('POST')}
        >
          {share ? 'Make a new link' : 'Make a link'}
        </button>
        {share && (
          <button
            type="button"
            className="link"
            disabled={state.busy}
            onClick={() => ask('DELETE')}
          >
            Turn the link off
          </button>
        )}
      </div>
      {share && !token && <p className="hint">A new link stops the old one.</p>}
      {state.error && (
        <p className="problem" role="alert">
          {state.error}
        </p>
      )}
    </div>
  );
}
