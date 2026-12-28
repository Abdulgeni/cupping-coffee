'use client';

import {
  ECX_PARTS,
  ECX_STEPS,
  type EcxChoice,
  type EcxKind,
  type EcxPart,
  type EcxSheet,
  judgeEcx,
  mostOf,
  pointsOf,
  SAMPLE_GRAMS,
  secondaryShare,
} from '@addis/contracts';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { type EcxDraft, keepDraft, keptDraft, readDraft } from '@/lib/ecx-draft';
import { ecxNotes, ecxProblems } from '@/lib/ecx-words';
import { problem, send } from '@/lib/send';
import { EcxCard } from './ecx-result';
import { Field } from './field';

type Props = {
  lotId: string;
  /** What the form starts with. */
  start: EcxDraft;
  /** The sheet that is completed or corrected. */
  from?: string;
  /** Where the numbers came from that nobody typed here. */
  source?: string;
};

const KINDS: { id: EcxKind; name: string }[] = [
  { id: 'washed', name: 'Washed' },
  { id: 'unwashed', name: 'Natural' },
];

export function EcxForm({ lotId, start, from, source }: Props) {
  const router = useRouter();
  const [draft, setDraft] = useState(start);
  const [isKept, setKept] = useState(false);
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  // The same sheet keeps its id when it is sent again after a lost answer.
  const id = useRef('');

  useEffect(() => {
    const kept = keptDraft(lotId, from);
    if (!kept) return;
    setDraft(kept);
    setKept(true);
  }, [from, lotId]);

  const set = (part: Partial<EcxDraft>) => {
    const next = { ...draft, ...part };
    setDraft(next);
    setState({ busy: false });
    id.current = '';
    keepDraft(lotId, from, next);
    setKept(true);
  };
  const startAgain = () => {
    setDraft(start);
    setState({ busy: false });
    setKept(false);
    keepDraft(lotId, from, null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const read = readDraft(draft);
    if ('problem' in read) return setState({ busy: false, error: read.problem });
    if (judgeEcx(read.sheet).total === 0) {
      return setState({ busy: false, error: 'Nothing is filled in yet.' });
    }
    setState({ busy: true });
    id.current ||= crypto.randomUUID();
    const body = { id: id.current, ago: 0, sheet: read.sheet };
    const answer = await send('POST', `/v1/lots/${lotId}/ecx`, body);
    if (!answer.ok) return setState({ busy: false, error: problem(answer.status) });
    keepDraft(lotId, from, null);
    router.push(`/lots/${lotId}?part=ecx`);
    router.refresh();
  };

  // Something half typed does not make the result jump.
  const last = useRef<EcxSheet>(undefined);
  const read = readDraft(draft);
  if ('sheet' in read) last.current = read.sheet;
  const sheet = 'sheet' in read ? read.sheet : last.current;
  const result = sheet && judgeEcx(sheet);
  const grams = sheet?.secondaryGrams ?? null;
  const problems = sheet && result ? ecxProblems(sheet, result) : [];
  const notes = sheet && result ? ecxNotes({ ...sheet, remarks: '' }, result) : [];
  const steps = (part: EcxChoice, hint?: string) => (
    <Steps
      part={part}
      hint={hint}
      chosen={draft[part]}
      onChoose={(step) => set({ [part]: step === draft[part] ? '' : step })}
    />
  );
  const earned = (part: EcxPart) => {
    const points = sheet ? pointsOf(sheet, part) : null;
    return points === null || !sheet ? '' : `${points} of ${mostOf(sheet.kind, part)} points`;
  };

  return (
    <form className="grading" onSubmit={submit} noValidate>
      <aside className="ecx-side" aria-live="polite">
        {result ? (
          <EcxCard result={result} />
        ) : (
          <p className="ecx-card">Choose the process first.</p>
        )}
      </aside>
      <div className="grading-parts">
        <section>
          <h2>Process</h2>
          <p className="hint">
            The ECX has one table for washed coffee and one for natural coffee.
          </p>
          <div className="ecx-steps" data-few>
            {KINDS.map((kind) => (
              <button
                key={kind.id}
                type="button"
                aria-pressed={draft.kind === kind.id}
                onClick={() => set({ kind: kind.id })}
              >
                {kind.name}
              </button>
            ))}
          </div>
        </section>
        <section>
          <h2>Raw beans</h2>
          <p className="hint">
            Up to 40 points. Use a sample of {SAMPLE_GRAMS} g. {source}
          </p>
          <div className="lot-fields">
            <Field
              id="primary"
              label="Primary defects (beans)"
              inputMode="numeric"
              placeholder="0"
              maxLength={4}
              hint={
                earned('primary') || 'Full black, full sour, fungus, insect damage, foreign matter'
              }
              value={draft.primary}
              onChange={(e) => set({ primary: e.target.value })}
            />
            <Field
              id="secondaryGrams"
              label="Secondary defects (g)"
              inputMode="decimal"
              placeholder="0"
              maxLength={6}
              hint={
                grams === null
                  ? 'Weigh all beans with a lighter defect together'
                  : `${Number(secondaryShare(grams).toFixed(1))}% of the sample, ${earned('secondary')}`
              }
              value={draft.secondaryGrams}
              onChange={(e) => set({ secondaryGrams: e.target.value })}
            />
          </div>
          {draft.kind !== 'unwashed' && (
            <>
              {steps('shape')}
              {steps('color')}
            </>
          )}
          {steps('odor', 'How much do the beans smell of something other than coffee?')}
        </section>
        <section>
          <h2>Cup</h2>
          <p className="hint">
            Up to 60 points. Taste five cups of the sample. You can save now, and add the cup later.
          </p>
          {steps('cleanness', 'A bad cup has a strange taste or smell.')}
          {steps('acidity')}
          {steps('body')}
          {steps('flavor')}
        </section>
        <section>
          <h2>For export</h2>
          <p className="hint">These two give no points. The ECX asks for them before export.</p>
          <div className="lot-fields">
            <Field
              id="moisture"
              label="Moisture (%)"
              inputMode="decimal"
              placeholder="10.8"
              maxLength={6}
              hint="At most 11.5"
              value={draft.moisture}
              onChange={(e) => set({ moisture: e.target.value })}
            />
            <Field
              id="screen14"
              label="On screen 14 or larger (%)"
              inputMode="decimal"
              placeholder="95"
              maxLength={6}
              hint="At least 85"
              value={draft.screen14}
              onChange={(e) => set({ screen14: e.target.value })}
            />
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
        {problems.length + notes.length > 0 && (
          <div className="ecx-notes" aria-live="polite">
            {problems.map((text) => (
              <p key={text} className="ecx-over">
                {text}
              </p>
            ))}
            {notes.map((note) => (
              <p key={note}>{note}</p>
            ))}
          </div>
        )}
        {state.error && (
          <p className="problem" role="alert">
            {state.error}
          </p>
        )}
        <div className="grading-end">
          <button type="submit" className="button" disabled={state.busy}>
            {state.busy ? 'Saving\u2026' : 'Save the sheet'}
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

type StepsProps = {
  part: EcxChoice;
  hint?: string | undefined;
  chosen: string;
  onChoose: (step: string) => void;
};

/** The words of the ECX for one part, the best one first. */
function Steps({ part, hint, chosen, onChoose }: StepsProps) {
  return (
    <fieldset className="ecx-choice">
      <legend>{ECX_PARTS[part]}</legend>
      {hint && <p>{hint}</p>}
      <div className="ecx-steps">
        {ECX_STEPS[part].map(({ id, name, points }) => (
          <button key={id} type="button" aria-pressed={chosen === id} onClick={() => onChoose(id)}>
            {name}
            <small>{points}</small>
          </button>
        ))}
      </div>
    </fieldset>
  );
}
