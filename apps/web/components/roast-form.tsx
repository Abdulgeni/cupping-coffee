'use client';

import { type RoastProblem, RoastProblemSchema, type SampleRoast } from '@addis/contracts';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import {
  EMPTY_ROAST,
  keepRoast,
  keptRoast,
  localTime,
  type RoastDraft,
  readRoast,
  roastDraftOf,
  secondsOf,
} from '@/lib/roast-draft';
import { minutesOf } from '@/lib/roast-words';
import { problem, send } from '@/lib/send';
import { useAwake } from '@/lib/table-tools';
import { Field } from './field';

const PROBLEMS: Record<RoastProblem, string> = {
  underdeveloped: 'Underdeveloped: tastes of grass or grain',
  burnt: 'Burnt: dark or oily spots, or dark tips',
  baked: 'Baked: roasted too slowly, tastes flat',
};

/** Writes down a roast while it happens or after it. With `known`, it completes an older one. */
export function RoastForm({ lotId, known }: { lotId: string; known?: SampleRoast }) {
  const router = useRouter();
  const [draft, setDraft] = useState<RoastDraft>(() => (known ? roastDraftOf(known) : EMPTY_ROAST));
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  // The same roast keeps its id when it is sent again after a lost answer.
  const id = useRef(known?.id ?? '');

  useEffect(() => {
    if (known) return;
    setDraft(keptRoast(lotId) ?? { ...EMPTY_ROAST, roastedAt: localTime(Date.now()) });
  }, [known, lotId]);

  const set = (part: Partial<RoastDraft>) => {
    const next = { ...draft, ...part };
    setDraft(next);
    setState({ busy: false });
    if (!known) keepRoast(lotId, next);
  };
  const text = (key: 'time' | 'firstCrack' | 'greenGrams' | 'roastedGrams' | 'color') => ({
    id: key,
    value: draft[key],
    onChange: (event: { target: { value: string } }) => set({ [key]: event.target.value }),
  });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (draft.startedAt !== null) {
      return setState({
        busy: false,
        error: 'The roast is still running. Press \u201cBeans out\u201d.',
      });
    }
    const read = readRoast(draft, Date.now());
    if ('problem' in read) return setState({ busy: false, error: read.problem });
    setState({ busy: true });
    id.current ||= crypto.randomUUID();
    const answer = await send('PUT', `/v1/lots/${lotId}/roasts/${id.current}`, read);
    if (!answer.ok) {
      const error = problem(answer.status, {
        423: 'A revealed table used this roast, so it stays as it is.',
      });
      return setState({ busy: false, error });
    }
    if (!known) keepRoast(lotId, null);
    router.push(`/lots/${lotId}?part=roast`);
    router.refresh();
  };

  return (
    <form className="roasting" onSubmit={submit} noValidate>
      {!known && <Timer draft={draft} onChange={set} />}
      <section>
        <h2>The roast</h2>
        <p className="hint">
          {known
            ? 'Add what you measured after the roast.'
            : 'The timer fills in the times. You can also type them.'}
        </p>
        <div className="lot-fields">
          <Field
            id="roastedAt"
            label="The beans came out at"
            type="datetime-local"
            value={draft.roastedAt}
            onChange={(e) => set({ roastedAt: e.target.value })}
          />
          <Field label="Roast time" placeholder="9:30" inputMode="numeric" {...text('time')} />
          <Field
            label="First crack at"
            placeholder="7:45"
            inputMode="numeric"
            {...text('firstCrack')}
          />
        </div>
      </section>
      <section>
        <h2>Weight and color</h2>
        <p className="hint">
          Measure the color on ground coffee, 30 minutes to 4 hours after the roast. You can save
          now, and add it later.
        </p>
        <div className="lot-fields">
          <Field
            label="Green beans (g)"
            placeholder="100"
            inputMode="decimal"
            {...text('greenGrams')}
          />
          <Field
            label="Roasted beans (g)"
            placeholder="86"
            inputMode="decimal"
            {...text('roastedGrams')}
          />
          <Field
            label="Color (Agtron Gourmet)"
            placeholder="63"
            inputMode="decimal"
            {...text('color')}
          />
        </div>
      </section>
      <section>
        <h2>Is something wrong with it?</h2>
        <p className="hint">Do not cup such a roast. The SCA asks to roast the sample again.</p>
        <div className="roast-problems">
          {RoastProblemSchema.options.map((one) => (
            <label key={one}>
              <input
                type="checkbox"
                checked={draft.problems.includes(one)}
                onChange={(e) =>
                  set({
                    problems: e.target.checked
                      ? [...draft.problems, one]
                      : draft.problems.filter((other) => other !== one),
                  })
                }
              />
              <span>{PROBLEMS[one]}</span>
            </label>
          ))}
        </div>
        <div className="field">
          <label htmlFor="remarks">Remarks</label>
          <textarea
            id="remarks"
            rows={3}
            maxLength={300}
            value={draft.remarks}
            onChange={(e) => set({ remarks: e.target.value })}
          />
        </div>
      </section>
      {state.error && (
        <p className="problem" role="alert">
          {state.error}
        </p>
      )}
      <button type="submit" className="button" disabled={state.busy}>
        {state.busy ? 'Saving\u2026' : 'Save the roast'}
      </button>
    </form>
  );
}

/** The end of the line under the clock. Most sample roasts are done long before. */
const LINE_SECONDS = 15 * 60;

type TimerProps = { draft: RoastDraft; onChange: (part: Partial<RoastDraft>) => void };

/** Runs from the time at which the beans went in, so it is right after a break too. */
function Timer({ draft, onChange }: TimerProps) {
  const { startedAt } = draft;
  const [now, setNow] = useState(0);
  const isRunning = startedAt !== null;
  useAwake();
  useEffect(() => {
    if (!isRunning) return;
    const look = () => setNow(Date.now());
    look();
    const tick = setInterval(look, 250);
    return () => clearInterval(tick);
  }, [isRunning]);

  const passed = () => (startedAt === null ? 0 : Math.max(0, (Date.now() - startedAt) / 1000));
  const typed = secondsOf(draft.time);
  const crack = secondsOf(draft.firstCrack);
  const seconds = isRunning
    ? Math.max(0, (now - startedAt) / 1000)
    : Number.isNaN(typed)
      ? 0
      : typed;
  const placeOf = (time: number) => `${Math.min(100, (time / LINE_SECONDS) * 100)}%`;
  return (
    <div className="roast-timer">
      <p className="roast-clock" role="timer">
        {minutesOf(seconds)}
      </p>
      <div className="roast-line" aria-hidden="true">
        <i style={{ inlineSize: placeOf(seconds) }} />
        {!Number.isNaN(crack) && <b style={{ insetInlineStart: placeOf(crack) }} />}
      </div>
      <p>
        {!Number.isNaN(crack)
          ? `First crack at ${minutesOf(crack)}`
          : isRunning
            ? 'Listen for the first crack.'
            : 'Press it when the beans go into the roaster.'}
      </p>
      <div className="roast-buttons">
        {isRunning ? (
          <>
            {Number.isNaN(crack) && (
              <button
                type="button"
                className="button outline"
                onClick={() => onChange({ firstCrack: minutesOf(passed()) })}
              >
                First crack
              </button>
            )}
            <button
              type="button"
              className="button"
              onClick={() =>
                onChange({
                  startedAt: null,
                  time: minutesOf(passed()),
                  roastedAt: localTime(Date.now()),
                })
              }
            >
              Beans out
            </button>
            <button
              type="button"
              className="link"
              onClick={() => onChange({ startedAt: null, time: '', firstCrack: '' })}
            >
              Stop without saving
            </button>
          </>
        ) : (
          <button
            type="button"
            className={seconds > 0 ? 'button outline' : 'button'}
            onClick={() => onChange({ startedAt: Date.now(), time: '', firstCrack: '' })}
          >
            {seconds > 0 ? 'Start again' : 'Beans in'}
          </button>
        )}
      </div>
    </div>
  );
}
