'use client';

import { type Protocol, type Score, ScoreSchema, scoreSheet } from '@addis/protocols';
import Image from 'next/image';
import { useReducer, useState } from 'react';
import { problem, send } from '@/lib/send';
import { emptySheet, type SheetAction, sheetReducer } from '@/lib/sheet-state';
import spoons from '@/photos/spoons.jpg';
import { Bowl } from './bowl';
import { Brand } from './brand';
import { Reveal } from './reveal';
import { SheetEditor } from './sheet-editor';

type Final =
  | { status: 'none' }
  | { status: 'sending' }
  | { status: 'failed'; message: string }
  | { status: 'done'; total: number };

export function ScoreSheet({ protocol }: { protocol: Protocol }) {
  const [state, dispatch] = useReducer(sheetReducer(protocol), protocol, emptySheet);
  const [final, setFinal] = useState<Final>({ status: 'none' });
  const [revealed, setRevealed] = useState(false);
  const { sheet } = state;

  const preview = scoreSheet(protocol, sheet);

  const change = (action: SheetAction) => {
    setFinal({ status: 'none' });
    dispatch(action);
  };

  const confirm = async () => {
    setFinal({ status: 'sending' });
    const answer = await send('POST', '/v1/scores', sheet);
    const score = ScoreSchema.safeParse(answer.ok ? answer.data : null);
    if (score.data?.status === 'complete') {
      setFinal({ status: 'done', total: score.data.total });
      setRevealed(true);
    } else {
      const signedOut = 'You are signed out. Sign in in another tab, then try again.';
      const message = problem(answer.ok ? 0 : answer.status, { 401: signedOut });
      setFinal({ status: 'failed', message: `${message} Your sheet is still here.` });
    }
  };

  return (
    <main className="sheet">
      <header className="sheet-top">
        <Image src={spoons} alt="" priority sizes="(max-width: 860px) 100vw, 60vw" quality={85} />
        <Brand />
        <div className="sheet-title">
          <h1>Practice sheet</h1>
          <p>{protocol.name}</p>
        </div>
        <Bowl seed={417} pixels={360} className="sheet-bowl" />
      </header>

      <div className="sheet-body">
        <SheetEditor protocol={protocol} state={state} change={change} />
      </div>

      <Result
        preview={preview}
        final={final}
        protocol={protocol}
        onConfirm={confirm}
        onClear={() => change({ type: 'clear' })}
      />
      {revealed && final.status === 'done' && (
        <Reveal
          total={final.total}
          form={protocol.name}
          onClose={() => setRevealed(false)}
          onNew={() => {
            setRevealed(false);
            change({ type: 'clear' });
          }}
        />
      )}
    </main>
  );
}

function Result(props: {
  preview: Score;
  final: Final;
  protocol: Protocol;
  onConfirm: () => void;
  onClear: () => void;
}) {
  const { preview, final, onConfirm, onClear } = props;
  const complete = preview.status === 'complete';
  const hint = () => {
    if (final.status === 'failed') return final.message;
    if (final.status === 'done') return 'Final score, confirmed by the server';
    if (complete)
      return preview.deductions ? `Includes ${preview.deductions} points off` : 'Preview';
    if (preview.missing.includes('defectType') && preview.missing.length === 1)
      return 'Choose the kind of defect';
    return `${preview.missing.filter((m) => m !== 'defectType').length} left to rate`;
  };
  const total = final.status === 'done' ? final.total : complete ? preview.total : undefined;

  return (
    <footer className="result">
      <div aria-live="polite">
        <strong>{total === undefined ? '\u2013' : total.toFixed(2)}</strong>
        <span>{hint()}</span>
      </div>
      {final.status === 'done' ? (
        <button type="button" className="button" onClick={onClear}>
          Start a new sheet
        </button>
      ) : (
        <button
          type="button"
          className="button"
          disabled={!complete || final.status === 'sending'}
          onClick={onConfirm}
        >
          {final.status === 'sending'
            ? 'Scoring\u2026'
            : final.status === 'failed'
              ? 'Try again'
              : 'Get the final score'}
        </button>
      )}
    </footer>
  );
}
