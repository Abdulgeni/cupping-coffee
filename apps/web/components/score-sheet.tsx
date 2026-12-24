'use client';

import { type Protocol, type Score, ScoreSchema, type Section, scoreSheet } from '@addis/protocols';
import Image from 'next/image';
import { useReducer, useState } from 'react';
import { problem, send } from '@/lib/send';
import { emptySheet, type SheetAction, sheetReducer } from '@/lib/sheet-state';
import spoons from '@/photos/spoons.jpg';
import { Bowl } from './bowl';
import { Brand } from './brand';
import { Reveal } from './reveal';

type Final =
  | { status: 'none' }
  | { status: 'sending' }
  | { status: 'failed'; message: string }
  | { status: 'done'; total: number };

type ScaleSection = Extract<Section, { kind: 'scale' }>;

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
const range = (from: number, to: number, step: number) =>
  Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
const show = (value: number, step: number) => (step < 1 ? value.toFixed(2) : String(value));

export function ScoreSheet({ protocol }: { protocol: Protocol }) {
  const [state, dispatch] = useReducer(sheetReducer(protocol), protocol, emptySheet);
  const [final, setFinal] = useState<Final>({ status: 'none' });
  const [revealed, setRevealed] = useState(false);
  const { sheet } = state;

  const scales = protocol.sections.filter((s) => s.kind === 'scale');
  const checks = protocol.sections.filter((s) => s.kind === 'cupCheck');
  const active = scales.find((s) => s.id === state.active) ?? scales[0];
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
        <section aria-label="Ratings">
          <div className="tiles">
            {scales.map((section) => (
              <button
                key={section.id}
                type="button"
                className="tile"
                aria-pressed={section.id === active?.id}
                onClick={() => change({ type: 'select', section: section.id })}
              >
                <span>{section.label.replace('/', '/\u200b')}</span>
                <strong>
                  {sheet.ratings[section.id] === undefined
                    ? '\u2013'
                    : show(sheet.ratings[section.id] ?? 0, section.step)}
                </strong>
              </button>
            ))}
          </div>
          {active && (
            <Rating
              section={active}
              value={sheet.ratings[active.id]}
              words={protocol.ratingWords}
              onRate={(value, advance) =>
                change({ type: 'rate', section: active.id, value, advance })
              }
            />
          )}
        </section>

        <section aria-label="Cups">
          <Cups protocol={protocol} checks={checks} state={sheet} change={change} />
        </section>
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

function Rating(props: {
  section: ScaleSection;
  value: number | undefined;
  words: string[] | undefined;
  onRate: (value: number, advance: boolean) => void;
}) {
  const { section, value, words, onRate } = props;
  const quarters = section.step < 1;
  const whole = value === undefined ? undefined : Math.floor(value);
  const main = range(section.min, section.max, quarters ? 1 : section.step);
  const word = value === undefined ? 'How good is it?' : words?.[main.indexOf(value)];

  return (
    <div className="rating">
      <div className="rating-head">
        <h2>{section.label}</h2>
        <span aria-live="polite">{word}</span>
      </div>
      <div className="steps">
        {main.map((step, i) => (
          <button
            key={step}
            type="button"
            aria-pressed={(quarters ? whole : value) === step}
            aria-label={words?.[i] ? `${step}, ${words[i]}` : undefined}
            onClick={() => onRate(step, !quarters)}
          >
            {step}
          </button>
        ))}
      </div>
      {quarters && (
        <div className="steps">
          {range(0, 1 - section.step, section.step).map((part) => (
            <button
              key={part}
              type="button"
              aria-pressed={whole !== undefined && value === whole + part}
              disabled={whole === undefined || whole + part > section.max}
              onClick={() => onRate((whole ?? section.min) + part, true)}
            >
              {part.toFixed(2).slice(1)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Cups(props: {
  protocol: Protocol;
  checks: Extract<Section, { kind: 'cupCheck' }>[];
  state: ReturnType<typeof emptySheet>['sheet'];
  change: (action: SheetAction) => void;
}) {
  const { protocol, checks, state, change } = props;
  const labelOf = (mark: string) => protocol.marks.find((m) => m.id === mark)?.label;
  const types = protocol.marks.find(
    (m) => m.types && state.cups.some((c) => c.mark === m.id),
  )?.types;
  // Cups have no identity of their own: the first cup is always the first cup.
  const cups = state.cups.map((cup, index) => ({ ...cup, index, name: `Cup ${index + 1}` }));

  return (
    <div className="cups">
      <h2>Cups</h2>
      <div className="cup-row">
        {cups.map((cup) => (
          <button
            key={cup.name}
            type="button"
            className="cup"
            data-mark={protocol.marks.findIndex((m) => m.id === cup.mark) + 1}
            onClick={() => change({ type: 'nextMark', cup: cup.index })}
          >
            <span className="cup-top" aria-hidden="true" />
            <span className="sr">{cup.name}: </span>
            {labelOf(cup.mark) ?? cup.name}
          </button>
        ))}
      </div>
      {types ? (
        <fieldset className="types">
          <legend>What kind of defect?</legend>
          {types.map((type) => (
            <button
              key={type}
              type="button"
              aria-pressed={state.defectType === type}
              onClick={() => change({ type: 'defectType', value: type })}
            >
              {capital(type)}
            </button>
          ))}
        </fieldset>
      ) : (
        <p className="hint">
          Tap a cup to mark it: {protocol.marks.map((m) => m.label.toLowerCase()).join(', then ')}.
        </p>
      )}
      {checks.map((check) => (
        <fieldset key={check.id} className="check">
          <legend>{check.label}</legend>
          {cups.map((cup) => {
            const passed = !cup.failed.includes(check.id);
            return (
              <button
                key={cup.name}
                type="button"
                aria-pressed={passed}
                aria-label={`${check.label}, ${cup.name}`}
                onClick={() => change({ type: 'toggleCheck', cup: cup.index, section: check.id })}
              >
                {passed ? check.pointsPerCup : 0}
              </button>
            );
          })}
        </fieldset>
      ))}
    </div>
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
