'use client';

import type { SessionDetail } from '@addis/contracts';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { problem, send } from '@/lib/send';
import { Confirm } from './confirm';

type State = { busy: boolean; error?: string };
type Ask = SessionDetail['cuppers'][number]['asks'][number];
type Coffees = SessionDetail['coffees'];

const codeOf = (coffees: Coffees, id: string) => coffees.find((c) => c.id === id)?.code ?? '';

/** For the cupper: ask to change a sheet that is locked, and see what became of it. */
export function MyCorrections({ session }: { session: SessionDetail }) {
  const router = useRouter();
  const [isAsking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  const [chosen, setChosen] = useState('');
  const [state, setState] = useState<State>({ busy: false });
  const mine = session.mySheets ?? [];
  const locked = mine.filter((sheet) => sheet.total !== null && !sheet.correction);
  const coffeeId = locked.some((sheet) => sheet.coffeeId === chosen)
    ? chosen
    : (locked[0]?.coffeeId ?? '');
  const path = (id: string) => `/v1/sessions/${session.id}/sheets/${id}/correction`;
  const known = {
    409: 'This sheet is open already. Go back and look again.',
    423: 'The coffees are revealed, so no score can change any more.',
  };

  const ask = async () => {
    if (!reason.trim()) return setState({ busy: false, error: 'Write what went wrong.' });
    setState({ busy: true });
    const answer = await send('POST', path(coffeeId), { reason });
    setState({ busy: false, error: answer.ok ? undefined : problem(answer.status, known) });
    if (!answer.ok) return;
    setAsking(false);
    setReason('');
    router.refresh();
  };
  const takeBack = async (id: string) => {
    setState({ busy: true });
    const answer = await send('DELETE', path(id));
    setState({ busy: false, error: answer.ok ? undefined : problem(answer.status) });
    router.refresh();
  };

  return (
    <div className="corrections">
      {mine.map(({ coffeeId: id, correction }) =>
        correction === 'asked' ? (
          <p key={id} role="status">
            You asked to change <strong>{codeOf(session.coffees, id)}</strong>. The host has to open
            it.{' '}
            <button
              type="button"
              className="link"
              disabled={state.busy}
              onClick={() => takeBack(id)}
            >
              Take it back
            </button>
          </p>
        ) : (
          correction === 'opened' && (
            <p key={id} role="status">
              <strong>{codeOf(session.coffees, id)}</strong> is open again. Correct it and lock it,
              or it will not count.
            </p>
          )
        ),
      )}
      {state.error && !isAsking && (
        <p className="problem" role="alert">
          {state.error}
        </p>
      )}
      {locked.length > 0 && (
        <button
          type="button"
          className="link"
          onClick={() => {
            setState({ busy: false });
            setAsking(true);
          }}
        >
          Fix a mistake
        </button>
      )}
      {isAsking && (
        <Confirm
          title="Fix a mistake"
          action="Ask the host"
          busy={state.busy}
          error={state.error}
          onConfirm={ask}
          onClose={() => setAsking(false)}
        >
          <p>
            The host can open your sheet again until the reveal. After the reveal, everyone at this
            table can read your reason and your score before and after.
          </p>
          <div className="form">
            <div className="field">
              <label htmlFor="correct">Coffee</label>
              <select id="correct" value={coffeeId} onChange={(e) => setChosen(e.target.value)}>
                {locked.map((sheet) => (
                  <option key={sheet.coffeeId} value={sheet.coffeeId}>
                    {codeOf(session.coffees, sheet.coffeeId)}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="reason">What went wrong?</label>
              <textarea
                id="reason"
                rows={3}
                maxLength={200}
                value={reason}
                placeholder="I tapped 3 for acidity, but I meant 8"
                onChange={(e) => {
                  setReason(e.target.value);
                  setState({ busy: false });
                }}
              />
            </div>
          </div>
        </Confirm>
      )}
    </div>
  );
}

/** For the host: one request of a cupper. */
export function OpenSheet({
  sessionId,
  name,
  ask,
  coffees,
}: {
  sessionId: string;
  name: string;
  ask: Ask;
  coffees: Coffees;
}) {
  const router = useRouter();
  const [isAsking, setAsking] = useState(false);
  const [state, setState] = useState<State>({ busy: false });
  const code = codeOf(coffees, ask.coffeeId);
  const open = async () => {
    setState({ busy: true });
    const answer = await send('POST', `/v1/sessions/${sessionId}/corrections/${ask.id}/open`);
    const known = { 404: `${name} took this back.` };
    if (!answer.ok) return setState({ busy: false, error: problem(answer.status, known) });
    setAsking(false);
    router.refresh();
  };
  return (
    <div className="ask">
      <p>
        Wants to change <strong>{code}</strong>: {'\u201c'}
        {ask.reason}
        {'\u201d'}
      </p>
      <button
        type="button"
        className="link"
        onClick={() => {
          setState({ busy: false });
          setAsking(true);
        }}
      >
        Open the sheet<span className="sr"> of {name}</span>
      </button>
      {isAsking && (
        <Confirm
          title={`Open ${code} for ${name}?`}
          action="Open it"
          busy={state.busy}
          error={state.error}
          onConfirm={open}
          onClose={() => setAsking(false)}
        >
          <p>
            {name} can change this sheet, and has to lock it again before the reveal. The results
            will show the score before and after.
          </p>
        </Confirm>
      )}
    </div>
  );
}
