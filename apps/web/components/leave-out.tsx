'use client';

import type { SessionDetail } from '@addis/contracts';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { problem, send } from '@/lib/send';
import { Confirm } from './confirm';

type Cupper = Pick<SessionDetail['cuppers'][number], 'id' | 'name' | 'leftOut'>;

/**
 * Keeps the scores of one cupper out of every average, for a reason that everybody at the
 * table reads. It can be undone, also after the reveal.
 */
export function LeaveOut({ sessionId, cupper }: { sessionId: string; cupper: Cupper }) {
  const router = useRouter();
  const [isAsking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  const isOut = cupper.leftOut !== null;

  const run = async () => {
    if (!isOut && !reason.trim()) {
      return setState({ busy: false, error: 'Write why. Everybody at the table reads it.' });
    }
    setState({ busy: true });
    const path = `/v1/sessions/${sessionId}/cuppers/${cupper.id}/left-out`;
    const answer = isOut
      ? await send('DELETE', path)
      : await send('POST', path, { reason: reason.trim() });
    if (!answer.ok) return setState({ busy: false, error: problem(answer.status) });
    setAsking(false);
    setState({ busy: false });
    router.refresh();
  };

  return (
    <>
      <button type="button" className="link leave-out" onClick={() => setAsking(true)}>
        {isOut ? 'Count again' : 'Leave out'}
      </button>
      {isAsking && (
        <Confirm
          title={isOut ? `Count ${cupper.name} again?` : `Leave ${cupper.name} out?`}
          action={isOut ? 'Count again' : 'Leave out'}
          busy={state.busy}
          error={state.error}
          onConfirm={run}
          onClose={() => setAsking(false)}
        >
          {isOut ? (
            <p>The scores of {cupper.name} go back into every average.</p>
          ) : (
            <>
              <p>
                The scores stay on the sheets, but no average counts them: not this table, not the
                lots and not the agreement. You can undo it later.
              </p>
              <label htmlFor="leave-out-reason">Why?</label>
              <textarea
                id="leave-out-reason"
                rows={3}
                maxLength={200}
                value={reason}
                placeholder="For example: still in training"
                onChange={(event) => setReason(event.target.value)}
              />
            </>
          )}
        </Confirm>
      )}
    </>
  );
}

/** The line that everybody reads under a cupper who does not count. */
export function leftOutWords({ name, leftOut }: Cupper) {
  return leftOut ? `${name} is left out by ${leftOut.by}: ${leftOut.reason}` : '';
}
