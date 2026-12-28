'use client';

import {
  CHECK_POINTS,
  FormFieldsSchema,
  MAX_CHECKS,
  MAX_PARTS,
  type OwnForm,
  SCALES,
  type ScaleId,
} from '@addis/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState, useTransition } from 'react';
import { problem, send } from '@/lib/send';
import { plural } from '@/lib/words';

type Item = { key: string; id?: string; label: string };
type Draft = {
  id?: string;
  version?: number;
  name: string;
  scale: ScaleId;
  cups: number;
  parts: Item[];
  checks: Item[];
};

const item = (label = '', id?: string): Item => ({
  key: id ?? crypto.randomUUID(),
  ...(id ? { id } : {}),
  label,
});
const blank = (): Draft => ({
  name: '',
  scale: '1-9',
  cups: 5,
  parts: [item('Aroma'), item('Flavor'), item('Overall')],
  checks: [],
});
const draftOf = (form: OwnForm): Draft => ({
  ...form,
  parts: form.parts.map(({ id, label }) => item(label, id)),
  checks: form.checks.map(({ id, label }) => item(label, id)),
});

export function OwnForms({ forms }: { forms: OwnForm[] }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>();
  const [retiring, setRetiring] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  // Until the new list is here, the old one must not be changed again.
  const [isLoading, load] = useTransition();
  const refresh = () => load(() => router.refresh());

  const open = (next: Draft | undefined) => {
    setError(undefined);
    setRetiring(undefined);
    setDraft(next);
  };

  const retire = async (id: string) => {
    setBusy(true);
    const answer = await send('DELETE', `/v1/forms/${id}`);
    setBusy(false);
    if (!answer.ok) return setError(problem(answer.status));
    open(undefined);
    refresh();
  };

  if (draft) {
    return (
      <Editor
        start={draft}
        onClose={() => open(undefined)}
        onSaved={() => {
          open(undefined);
          refresh();
        }}
      />
    );
  }

  return (
    <div className="own-forms">
      <p>
        Forms made by your lab, next to the standard ones. They are scored out of 100, and everybody
        in the team can cup with them.
      </p>
      {forms.length === 0 && <p className="notice">You have no form of your own yet.</p>}
      <ul aria-busy={isLoading}>
        {forms.map((form) => (
          <li key={form.id}>
            <div>
              <strong>{form.name}</strong>
              <span>
                {plural(form.parts.length, 'part')}, {SCALES[form.scale].name},{' '}
                {plural(form.cups, 'cup')}
              </span>
            </div>
            {retiring === form.id ? (
              <div className="own-actions">
                <p>Old results stay. New sessions can no longer use it.</p>
                <button
                  type="button"
                  className="button outline"
                  disabled={busy}
                  onClick={() => retire(form.id)}
                >
                  Yes, stop using it
                </button>
                <button type="button" className="link" onClick={() => setRetiring(undefined)}>
                  Keep it
                </button>
              </div>
            ) : (
              <div className="own-actions">
                <Link href={`/score/${form.id}`} className="link">
                  Try it
                </Link>
                <button
                  type="button"
                  className="link"
                  disabled={isLoading}
                  onClick={() => open(draftOf(form))}
                >
                  Change
                </button>
                <button
                  type="button"
                  className="link"
                  disabled={isLoading}
                  onClick={() => setRetiring(form.id)}
                >
                  Stop using
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <button type="button" className="button" onClick={() => open(blank())}>
        Make a form
      </button>
      {error && (
        <p className="problem" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function Editor(props: { start: Draft; onClose: () => void; onSaved: () => void }) {
  const [draft, setDraft] = useState(props.start);
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  const set = (change: Partial<Draft>) => setDraft((old) => ({ ...old, ...change }));
  const isNew = draft.id === undefined;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const clean = (items: Item[]) =>
      items
        .filter(({ label }) => label.trim())
        .map(({ id, label }) => ({ ...(id ? { id } : {}), label }));
    const fields = FormFieldsSchema.safeParse({
      name: draft.name,
      cups: draft.cups,
      parts: clean(draft.parts),
      checks: clean(draft.checks),
    });
    if (!fields.success) {
      return setState({
        busy: false,
        error: 'Give the form a name of two letters or more, and each part a different name.',
      });
    }
    setState({ busy: true });
    const answer = isNew
      ? await send('POST', '/v1/forms', { ...fields.data, scale: draft.scale })
      : await send('PUT', `/v1/forms/${draft.id}`, { ...fields.data, version: draft.version });
    if (answer.ok) return props.onSaved();
    setState({
      busy: false,
      error: problem(answer.status, {
        400: 'There is already a form with this name. Choose another one.',
        409: isNew
          ? 'You have as many forms as a lab can have. Stop using one first.'
          : 'Somebody else changed this form. Close it and open it again.',
      }),
    });
  };

  return (
    <form className="form own-editor" onSubmit={save}>
      <h2>{isNew ? 'A new form' : `Change ${props.start.name}`}</h2>
      {!isNew && <p className="hint">Sessions that used this form keep it as it was.</p>}
      <div className="field">
        <label htmlFor="name">Name of the form</label>
        <input
          id="name"
          value={draft.name}
          maxLength={40}
          required
          onChange={(e) => set({ name: e.target.value })}
        />
      </div>
      <div className="field">
        <label htmlFor="scale">Scale for every part</label>
        <select
          id="scale"
          value={draft.scale}
          disabled={!isNew}
          onChange={(e) => set({ scale: e.target.value as ScaleId })}
        >
          {Object.entries(SCALES).map(([id, { name }]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        {!isNew && <small>The scale stays, so that old and new results can be compared.</small>}
      </div>
      <div className="field">
        <label htmlFor="cups">Cups of each coffee</label>
        <select
          id="cups"
          value={draft.cups}
          onChange={(e) => set({ cups: Number(e.target.value) })}
        >
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>
      <Items
        legend="Parts to rate"
        one="part"
        items={draft.parts}
        most={MAX_PARTS}
        least={1}
        onChange={(parts) => set({ parts })}
      />
      <Items
        legend="Checks on each cup, if you want any"
        one="check"
        items={draft.checks}
        most={MAX_CHECKS}
        least={0}
        onChange={(checks) => set({ checks })}
      />
      <p className="hint">
        The score is out of 100. Each cup that passes a check counts {CHECK_POINTS} points before
        that. A cup marked as taint takes 2 off the score, and a fault takes 4.
      </p>
      {state.error && (
        <p className="problem" role="alert">
          {state.error}
        </p>
      )}
      <div className="own-actions">
        <button type="submit" className="button" disabled={state.busy}>
          Save the form
        </button>
        <button type="button" className="link" onClick={props.onClose}>
          Close without saving
        </button>
      </div>
    </form>
  );
}

function Items(props: {
  legend: string;
  one: string;
  items: Item[];
  most: number;
  least: number;
  onChange: (items: Item[]) => void;
}) {
  const { legend, one, items, most, least, onChange } = props;
  return (
    <fieldset className="own-items">
      <legend>{legend}</legend>
      {items.map((entry, i) => (
        <div key={entry.key}>
          <input
            aria-label={`Name of ${one} ${i + 1}`}
            value={entry.label}
            maxLength={20}
            onChange={(e) =>
              onChange(items.map((x) => (x === entry ? { ...x, label: e.target.value } : x)))
            }
          />
          <button
            type="button"
            className="link"
            aria-label={`Remove ${one} ${i + 1}`}
            disabled={items.length <= least}
            onClick={() => onChange(items.filter((x) => x !== entry))}
          >
            Remove
          </button>
        </div>
      ))}
      {items.length < most && (
        <button type="button" className="link" onClick={() => onChange([...items, item()])}>
          Add a {one}
        </button>
      )}
    </fieldset>
  );
}
