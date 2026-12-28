'use client';

import type { SessionDetail } from '@addis/contracts';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { problem, send } from '@/lib/send';
import { plural } from '@/lib/words';
import { Confirm } from './confirm';

/** At an open table nothing is left to reveal, so it only ends. */
const REVEAL_WORDS = {
  blind: {
    button: 'Reveal the coffees',
    title: 'Reveal the coffees?',
    action: 'Reveal now',
    text: 'Everyone will see the names, and no score can change after this.',
  },
  open: {
    button: 'Finish the table',
    title: 'Finish the table?',
    action: 'Finish it',
    text: 'Everyone will see the results, and no score can change after this.',
  },
};

export function HostActions({ session }: { session: SessionDetail }) {
  const router = useRouter();
  const [asking, setAsking] = useState<'reveal' | 'delete'>();
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  const open = session.cuppers.filter((cupper) => cupper.locked < session.coffees.length);
  const waiting = session.cuppers.filter((cupper) => cupper.asks.length > 0);
  const locked = session.cuppers.reduce((sum, cupper) => sum + cupper.locked, 0);

  const words = REVEAL_WORDS[session.kind === 'open' ? 'open' : 'blind'];
  const ask = (what: 'reveal' | 'delete') => {
    setState({ busy: false });
    setAsking(what);
  };
  const run = async (method: string, path: string, after: () => void) => {
    setState({ busy: true });
    const answer = await send(method, `/v1/sessions/${session.id}${path}`);
    if (!answer.ok) {
      const known = { 409: 'The scores changed in the meantime. Go back and look again.' };
      return setState({ busy: false, error: problem(answer.status, known) });
    }
    setAsking(undefined);
    after();
  };

  return (
    <div className="host-actions">
      <button
        type="button"
        className="button"
        disabled={locked === 0}
        onClick={() => ask('reveal')}
      >
        {words.button}
      </button>
      {locked === 0 ? (
        <button type="button" className="link" onClick={() => ask('delete')}>
          Delete this session
        </button>
      ) : (
        <p className="hint">
          {open.length === 0
            ? 'Every sheet is locked.'
            : `${plural(open.length, 'cupper')} not done`}
        </p>
      )}
      {asking === 'reveal' && (
        <Confirm
          title={words.title}
          action={words.action}
          busy={state.busy}
          error={state.error}
          onConfirm={() => run('POST', '/reveal', router.refresh)}
          onClose={() => setAsking(undefined)}
        >
          <p>{words.text}</p>
          {open.length > 0 && (
            <p>
              <strong>Not finished: {open.map((cupper) => cupper.name).join(', ')}.</strong> Their
              open sheets will be left out.
            </p>
          )}
          {waiting.length > 0 && (
            <p>
              <strong>
                Still wants to fix a mistake: {waiting.map((cupper) => cupper.name).join(', ')}.
              </strong>{' '}
              After this it is too late.
            </p>
          )}
        </Confirm>
      )}
      {asking === 'delete' && (
        <Confirm
          title="Delete this session?"
          action="Delete it"
          busy={state.busy}
          error={state.error}
          onConfirm={() => run('DELETE', '', () => router.push('/sessions'))}
          onClose={() => setAsking(undefined)}
        >
          <p>The codes, names and unfinished sheets will be gone. This cannot be undone.</p>
        </Confirm>
      )}
    </div>
  );
}
