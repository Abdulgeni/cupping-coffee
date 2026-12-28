'use client';

import {
  type Basis,
  FACTS,
  type Fact,
  type Facts,
  type LotVerdict,
  VERDICTS,
} from '@addis/contracts';
import { useRouter } from 'next/navigation';
import { type FormEvent, useRef, useState } from 'react';
import { problem, send } from '@/lib/send';
import { FactCells } from './fact-cells';

type Props = { lotId: string; basis: Basis; facts: Facts };

const PROBLEMS = {
  403: 'Only an admin can decide about a lot.',
  409: 'Something new came in about this lot. You see it here now. Look at it, then decide again.',
};

export function DecideForm({ lotId, basis, facts }: Props) {
  const router = useRouter();
  const [verdict, setVerdict] = useState<LotVerdict>();
  const [reason, setReason] = useState('');
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  // The same decision keeps its id when it is sent again after a lost answer.
  const id = useRef('');
  const missing = (Object.keys(FACTS) as Fact[]).filter((fact) => facts[fact] === null);

  const change = (edit: () => void) => {
    edit();
    id.current = '';
    setState({ busy: false });
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!verdict) return setState({ busy: false, error: 'Choose what happens with this lot.' });
    if (reason.trim() === '') return setState({ busy: false, error: 'Write down why.' });
    setState({ busy: true });
    id.current ||= crypto.randomUUID();
    const body = { id: id.current, ago: 0, verdict, reason, basis };
    const answer = await send('POST', `/v1/lots/${lotId}/decisions`, body);
    if (!answer.ok) {
      setState({ busy: false, error: problem(answer.status, PROBLEMS) });
      if (answer.status === 409) router.refresh();
      return;
    }
    router.push(`/lots/${lotId}?part=decision`);
    router.refresh();
  };

  return (
    <form className="deciding" onSubmit={submit} noValidate>
      <section>
        <h2>What the lab knows</h2>
        <p className="hint">The newest result of each kind. The decision keeps a copy of it.</p>
        <FactCells facts={facts} />
      </section>
      <section>
        <h2 id="verdict">What happens with this lot?</h2>
        <p className="hint">You can decide again later. The old decision stays in the history.</p>
        <fieldset className="verdicts" aria-labelledby="verdict">
          {VERDICTS.map((one) => (
            <button
              key={one.id}
              type="button"
              aria-pressed={verdict === one.id}
              onClick={() => change(() => setVerdict(one.id))}
            >
              {one.action}
            </button>
          ))}
        </fieldset>
      </section>
      <div className="field">
        <label htmlFor="reason">Why?</label>
        <textarea
          id="reason"
          rows={4}
          maxLength={500}
          aria-describedby="reason-hint"
          value={reason}
          onChange={(e) => change(() => setReason(e.target.value))}
        />
        <small id="reason-hint">Somebody should still understand it in a year.</small>
      </div>
      {verdict === 'approved' && missing.length > 0 && (
        <p className="ecx-over">
          You are approving it without: {missing.map((fact) => FACTS[fact]).join(', ')}.
        </p>
      )}
      {state.error && (
        <p className="problem" role="alert">
          {state.error}
        </p>
      )}
      <div className="grading-end">
        <button type="submit" className="button" disabled={state.busy}>
          {state.busy ? 'Saving\u2026' : 'Save the decision'}
        </button>
      </div>
    </form>
  );
}
