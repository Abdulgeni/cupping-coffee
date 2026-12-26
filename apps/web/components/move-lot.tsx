'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { problem, send } from '@/lib/send';

/** Puts a lot away when it is sold out, or brings it back. Nothing is lost. */
export function MoveLot({ id, isAway }: { id: string; isAway: boolean }) {
  const router = useRouter();
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  const move = async () => {
    setState({ busy: true });
    const answer = await send('PATCH', `/v1/lots/${id}`, { isAway: !isAway });
    setState({ busy: false, error: answer.ok ? undefined : problem(answer.status) });
    if (answer.ok) router.refresh();
  };
  return (
    <div className="move-lot">
      {isAway && <p>This lot is put away, so it is not offered for new tables.</p>}
      <button type="button" className="link" disabled={state.busy} onClick={move}>
        {isAway ? 'Bring it back' : 'Put it away'}
      </button>
      {state.error && (
        <p className="problem" role="alert">
          {state.error}
        </p>
      )}
    </div>
  );
}
