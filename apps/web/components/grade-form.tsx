'use client';

import {
  COLORS,
  DEFECTS,
  type DefectId,
  evenScreen,
  fullDefects,
  type Green,
  judgeGreen,
  MOST_CATEGORY_2,
  SAMPLE_GRAMS,
  SCREENS,
} from '@addis/contracts';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import {
  draftOf,
  EMPTY_DRAFT,
  type GreenDraft,
  gramsOf,
  keepDraft,
  keptDraft,
  readDraft,
} from '@/lib/green-draft';
import { sayMoisture, sayReason, saySize, screenName, verdictTitle } from '@/lib/green-words';
import { problem, send } from '@/lib/send';
import { Field } from './field';

/** Counts the defects in the green beans. It can start from an older grading to correct it. */
export function GradeForm({ lotId, from }: { lotId: string; from?: Green }) {
  const router = useRouter();
  const [draft, setDraft] = useState<GreenDraft>(() => (from ? draftOf(from) : EMPTY_DRAFT));
  const [isKept, setKept] = useState(false);
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  // The same grading keeps its id when it is sent again after a lost answer.
  const id = useRef('');

  useEffect(() => {
    const kept = from ? null : keptDraft(lotId);
    if (!kept) return;
    setDraft(kept);
    setKept(true);
  }, [from, lotId]);

  const change = (next: GreenDraft) => {
    setDraft(next);
    setState({ busy: false });
    id.current = '';
    if (from) return;
    keepDraft(lotId, next);
    setKept(true);
  };
  const set = (part: Partial<GreenDraft>) => change({ ...draft, ...part });
  const startAgain = () => {
    setDraft(EMPTY_DRAFT);
    setState({ busy: false });
    setKept(false);
    keepDraft(lotId, null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const read = readDraft(draft);
    if ('problem' in read) return setState({ busy: false, error: read.problem });
    setState({ busy: true });
    id.current ||= crypto.randomUUID();
    const body = { id: id.current, ago: 0, green: read.green };
    const answer = await send('POST', `/v1/lots/${lotId}/gradings`, body);
    if (!answer.ok) return setState({ busy: false, error: problem(answer.status) });
    keepDraft(lotId, null);
    router.push(`/lots/${lotId}?part=green`);
    router.refresh();
  };

  const grams = gramsOf(draft);
  const read = readDraft(draft);
  return (
    <form className="grading" onSubmit={submit} noValidate>
      <Result draft={draft} />
      <div className="grading-parts">
        {([1, 2] as const).map((category) => (
          <section key={category}>
            <h2>{category === 1 ? 'Category 1, serious' : 'Category 2, lighter'}</h2>
            <p className="hint">
              {category === 1
                ? 'Weigh 350 g and spread it on something black. Count a bean once, for its worst defect.'
                : `Up to ${MOST_CATEGORY_2} full defects are allowed here.`}
            </p>
            <ul className="defects">
              {DEFECTS.filter((defect) => defect.category === category).map((defect) => (
                <Counter
                  key={defect.id}
                  {...defect}
                  text={draft.defects[defect.id] ?? ''}
                  onChange={(text) => set({ defects: { ...draft.defects, [defect.id]: text } })}
                />
              ))}
            </ul>
          </section>
        ))}
        <section>
          <h2>Size</h2>
          <p className="hint">
            The grams that stay on each screen. Leave it empty if you did not sieve the sample.
          </p>
          <div className="screens">
            {SCREENS.map((screen) => (
              <Field
                key={screen}
                id={`screen-${screen}`}
                label={screenName(screen)}
                inputMode="decimal"
                value={draft.screens[screen] ?? ''}
                onChange={(e) => set({ screens: { ...draft.screens, [screen]: e.target.value } })}
              />
            ))}
          </div>
          <p className="screens-sum" aria-live="polite">
            {grams > 0 && `${Number(grams.toFixed(1))} of ${SAMPLE_GRAMS} g`}
            {grams > 0 && 'green' in read && `. ${saySize(evenScreen(read.green.screens))}`}
          </p>
        </section>
        <section>
          <h2>Water, color and smell</h2>
          <p className="hint">Fill in what you measured. The rest can stay empty.</p>
          <div className="lot-fields">
            <Field
              id="moisture"
              label="Moisture (%)"
              inputMode="decimal"
              placeholder="10.8"
              hint={'green' in read ? sayMoisture(read.green.moisture) || undefined : undefined}
              value={draft.moisture}
              onChange={(e) => set({ moisture: e.target.value })}
            />
            <Field
              id="waterActivity"
              label="Water activity (aw)"
              inputMode="decimal"
              placeholder="0.55"
              value={draft.waterActivity}
              onChange={(e) => set({ waterActivity: e.target.value })}
            />
            <div className="field">
              <label htmlFor="color">Color</label>
              <select
                id="color"
                value={draft.color}
                onChange={(e) => set({ color: e.target.value })}
              >
                <option value="">Not checked</option>
                {COLORS.map((color) => (
                  <option key={color.id} value={color.id}>
                    {color.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="odor">Smell</label>
              <select
                id="odor"
                value={draft.odor}
                onChange={(e) => set({ odor: e.target.value as GreenDraft['odor'] })}
              >
                <option value="">Not checked</option>
                <option value="clean">Only green coffee</option>
                <option value="strange">Something else</option>
              </select>
            </div>
            <div className="field wide">
              <label htmlFor="remarks">Remarks</label>
              <textarea
                id="remarks"
                rows={3}
                maxLength={300}
                value={draft.remarks}
                onChange={(e) => set({ remarks: e.target.value })}
              />
            </div>
          </div>
        </section>
        {state.error && (
          <p className="problem" role="alert">
            {state.error}
          </p>
        )}
        <div className="grading-end">
          <button type="submit" className="button" disabled={state.busy}>
            {state.busy ? 'Saving\u2026' : 'Save the grading'}
          </button>
          {isKept && (
            <button type="button" className="link" onClick={startAgain}>
              Start again
            </button>
          )}
        </div>
      </div>
    </form>
  );
}

type CounterProps = {
  id: DefectId;
  name: string;
  perFull: number;
  text: string;
  onChange: (text: string) => void;
};

function Counter({ id, name, perFull, text, onChange }: CounterProps) {
  const beans = Number(text) || 0;
  const add = (more: number) => onChange(beans + more > 0 ? String(beans + more) : '');
  const full = fullDefects(perFull, beans);
  return (
    <li data-found={beans > 0}>
      <Image src={`/defects/${id}.svg`} alt="" width={76} height={76} unoptimized />
      <div>
        <label htmlFor={`defect-${id}`}>{name}</label>
        <small>
          {beans > 0 && perFull > 1
            ? `${full} full, ${perFull} make one`
            : perFull === 1
              ? 'Each one is a full defect'
              : `${perFull} make a full defect`}
        </small>
      </div>
      <div className="counter">
        <button
          type="button"
          aria-label={`One ${name.toLowerCase()} less`}
          disabled={beans === 0}
          onClick={() => add(-1)}
        >
          {'\u2212'}
        </button>
        <input
          id={`defect-${id}`}
          inputMode="numeric"
          placeholder="0"
          maxLength={4}
          value={text}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
        />
        <button type="button" aria-label={`One ${name.toLowerCase()} more`} onClick={() => add(1)}>
          +
        </button>
      </div>
    </li>
  );
}

/** Counts along while somebody grades. Something half typed does not make it jump. */
function Result({ draft }: { draft: GreenDraft }) {
  const last = useRef<Green>(undefined);
  const read = readDraft({ ...draft, screens: {} });
  if ('green' in read) last.current = read.green;
  const green = last.current;
  if (!green) return null;
  const verdict = judgeGreen(green);
  const isClean = verdict.reasons.length === 0 && Object.keys(green.defects).length === 0;
  return (
    <aside className="green-result" aria-live="polite">
      <h2>{isClean ? 'No defects yet' : verdictTitle(verdict)}</h2>
      <dl>
        <div data-over={verdict.category1 > 0}>
          <dt>Category 1</dt>
          <dd>{verdict.category1}</dd>
        </div>
        <div data-over={verdict.category2 > MOST_CATEGORY_2}>
          <dt>Category 2</dt>
          <dd>
            {verdict.category2}
            <small> of {MOST_CATEGORY_2}</small>
          </dd>
        </div>
      </dl>
      {verdict.reasons.length > 0 && (
        <ul>
          {verdict.reasons.map((reason) => (
            <li key={reason}>{sayReason(reason, verdict, green)}</li>
          ))}
        </ul>
      )}
    </aside>
  );
}
