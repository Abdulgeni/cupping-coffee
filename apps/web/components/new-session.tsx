'use client';

import {
  canDescribe,
  type LotSummary,
  type Member,
  type NewSession as NewTable,
  type Process,
  ProcessSchema,
  type SampleRoast,
  type TableKind,
} from '@addis/contracts';
import type { Protocol } from '@addis/protocols';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useRef, useState } from 'react';
import { judgeSample, sayRoasted } from '@/lib/roast-words';
import { problem, send } from '@/lib/send';
import { describeLot, PROCESSES } from '@/lib/words';
import { Field } from './field';
import { RecipeFields, readRecipe, rememberRecipe } from './recipe-fields';
import {
  CodesField,
  HelperField,
  KindFields,
  PlanFields,
  readCodes,
  readPlan,
} from './table-fields';

const MAX_COFFEES = 12;
/** The lot is empty when the coffee is typed in. */
type Row = { key: number; lotId: string; name: string; origin: string; process: Process } & {
  /** Off when the sample is from a roast that nobody wrote down. */
  usesRoast: boolean;
};
const blank = (key: number): Row => ({
  key,
  lotId: '',
  name: '',
  origin: '',
  process: 'washed',
  usesRoast: true,
});

type Props = {
  me: Member;
  members: Member[];
  protocols: Protocol[];
  lots: LotSummary[];
  /** The lot that somebody wants to cup now. */
  firstLotId?: string;
  suggestedName: string;
  /** The time of the server when it made this page. */
  renderedAt: number;
};

export function NewSession({
  me,
  members,
  protocols,
  lots,
  firstLotId,
  suggestedName,
  renderedAt,
}: Props) {
  const router = useRouter();
  const nextKey = useRef(3);
  // The same table keeps its id when it is sent again after a lost answer.
  const sent = useRef({ id: '', table: '' });
  const [coffees, setCoffees] = useState<Row[]>(() => {
    const lotId = lots.find((lot) => lot.id === firstLotId)?.id ?? '';
    return [{ ...blank(0), lotId }, blank(1), blank(2)];
  });
  const [protocolId, setProtocolId] = useState(protocols[0]?.id ?? '');
  const [kind, setKind] = useState<TableKind>('blind');
  const [describes, setDescribes] = useState(false);
  const form = protocols.find((protocol) => protocol.id === protocolId);
  const mayDescribe = form !== undefined && canDescribe(form);
  const [cuppers, setCuppers] = useState<string[]>([]);
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });

  const roastOf = (lotId: string) => lots.find((lot) => lot.id === lotId)?.roast ?? null;
  const edit = (key: number, change: Partial<Row>) =>
    setCoffees((rows) => rows.map((row) => (row.key === key ? { ...row, ...change } : row)));
  const toggle = (id: string) => {
    setCuppers((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
    setState({ busy: false });
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    if (cuppers.length === 0) return setState({ busy: false, error: 'Choose who will cup.' });
    setState({ busy: true });
    const table = {
      name: String(fields.get('name')),
      protocolId,
      coffees: coffees.map(({ lotId, usesRoast, name, origin, process }) =>
        lotId
          ? { lotId, roastId: (usesRoast && roastOf(lotId)?.id) || null }
          : { name, origin, process },
      ),
      cupperIds: cuppers,
      recipe: readRecipe(fields),
      describes: describes && mayDescribe,
      kind,
      codes: readCodes(fields),
      helperId: kind === 'double' ? String(fields.get('helperId')) : null,
      ...readPlan(fields),
    } satisfies NewTable;
    const content = JSON.stringify(table);
    if (sent.current.table !== content) {
      sent.current = { id: crypto.randomUUID(), table: content };
    }
    const answer = await send('POST', '/v1/sessions', { id: sent.current.id, ...table });
    const id = answer.ok ? (answer.data as { id?: string } | null)?.id : undefined;
    if (id) {
      rememberRecipe(table.recipe);
      router.push(`/sessions/${id}`);
    } else setState({ busy: false, error: problem(answer.ok ? 0 : answer.status) });
  };

  return (
    <form className="new-session" onSubmit={submit}>
      <KindFields kind={kind} onChange={setKind} />
      <section>
        <h2>Coffees</h2>
        <p className="hint">{NAMES_HINT[kind]}</p>
        {lots.length === 0 && (
          <p className="hint">
            Tip: <Link href="/lots/new">save a coffee as a lot</Link>, and every table adds to its
            history.
          </p>
        )}
        <ol className="coffee-rows">
          {coffees.map((coffee, index) => (
            <li key={coffee.key} data-lots={lots.length > 0} data-lot={coffee.lotId !== ''}>
              {lots.length > 0 && (
                <div className="field">
                  <label htmlFor={`lot-${coffee.key}`}>Coffee {index + 1}</label>
                  <select
                    id={`lot-${coffee.key}`}
                    value={coffee.lotId}
                    onChange={(e) => edit(coffee.key, { lotId: e.target.value, usesRoast: true })}
                  >
                    <option value="">Type it in</option>
                    {lots.map((lot) => (
                      <option key={lot.id} value={lot.id}>
                        {[lot.name, describeLot(lot)].filter(Boolean).join(', ')}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {coffee.lotId !== '' && (
                <RowRoast
                  roast={roastOf(coffee.lotId)}
                  lotId={coffee.lotId}
                  isUsed={coffee.usesRoast}
                  now={renderedAt}
                  onToggle={() => edit(coffee.key, { usesRoast: !coffee.usesRoast })}
                />
              )}
              {coffee.lotId === '' && (
                <>
                  <div className="field">
                    <label htmlFor={`name-${coffee.key}`}>
                      {lots.length > 0 ? 'Name' : `Coffee ${index + 1}`}
                    </label>
                    <input
                      id={`name-${coffee.key}`}
                      value={coffee.name}
                      placeholder="Lot or farm name"
                      maxLength={80}
                      required
                      onChange={(e) => edit(coffee.key, { name: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor={`origin-${coffee.key}`}>Origin</label>
                    <input
                      id={`origin-${coffee.key}`}
                      value={coffee.origin}
                      placeholder="Yirgacheffe"
                      maxLength={80}
                      onChange={(e) => edit(coffee.key, { origin: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor={`process-${coffee.key}`}>Process</label>
                    <select
                      id={`process-${coffee.key}`}
                      value={coffee.process}
                      onChange={(e) => edit(coffee.key, { process: e.target.value as Process })}
                    >
                      {ProcessSchema.options.map((process) => (
                        <option key={process} value={process}>
                          {PROCESSES[process]}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}
              <button
                type="button"
                className="link"
                disabled={coffees.length === 1}
                onClick={() => setCoffees((rows) => rows.filter((r) => r.key !== coffee.key))}
              >
                Remove<span className="sr"> coffee {index + 1}</span>
              </button>
            </li>
          ))}
        </ol>
        {coffees.length < MAX_COFFEES && (
          <button
            type="button"
            className="button outline"
            onClick={() => setCoffees((rows) => [...rows, blank(nextKey.current++)])}
          >
            Add a coffee
          </button>
        )}
      </section>

      <section className="form">
        <Field
          id="name"
          label="Session name"
          defaultValue={suggestedName}
          maxLength={80}
          required
        />
        {kind === 'double' && <HelperField people={members.filter(({ id }) => id !== me.id)} />}
        <PlanFields category={null} heldAt={null} />
        <CodesField />
        <div className="field">
          <label htmlFor="protocol">Form</label>
          <select id="protocol" value={protocolId} onChange={(e) => setProtocolId(e.target.value)}>
            {protocols.map((protocol) => (
              <option key={protocol.id} value={protocol.id}>
                {protocol.name}
              </option>
            ))}
          </select>
        </div>
        {mayDescribe && (
          <fieldset className="cuppers describes">
            <legend>Describe the coffees too?</legend>
            <label>
              <input
                type="checkbox"
                checked={describes}
                onChange={(e) => setDescribes(e.target.checked)}
              />
              <span>Yes, also say how strong each part is</span>
            </label>
            <p className="hint">
              Cuppers then add a strength from 0 to 15, the main tastes and the mouthfeel. It takes
              longer, and it never changes the score.
            </p>
          </fieldset>
        )}
        <RecipeFields />
        <fieldset className="cuppers">
          <legend>Who will cup?</legend>
          {members.map((member) => (
            <label key={member.id}>
              <input
                type="checkbox"
                checked={cuppers.includes(member.id)}
                onChange={() => toggle(member.id)}
              />
              <span>
                {member.name}
                {member.id === me.id && ' (you)'}
              </span>
            </label>
          ))}
        </fieldset>
        {kind === 'blind' && cuppers.includes(me.id) && (
          <p className="hint">
            You know the names, so your own scores will be shown but not counted in the average.
          </p>
        )}
        {state.error && (
          <p className="problem" role="alert">
            {state.error}
          </p>
        )}
        <button type="submit" className="button" disabled={state.busy}>
          {state.busy ? 'Setting the table\u2026' : 'Set the table'}
        </button>
      </section>
    </form>
  );
}

const NAMES_HINT: Record<TableKind, string> = {
  blind: 'Only you see these names until the reveal. Cuppers see codes.',
  double: 'You see these names with a tag, and never with their code, until the reveal.',
  open: 'Everybody at the table sees these names.',
};

type RowRoastProps = {
  roast: SampleRoast | null;
  lotId: string;
  isUsed: boolean;
  now: number;
  onToggle: () => void;
};

/** Says whether the newest sample of a lot is ready, before it goes on the table. */
function RowRoast({ roast, lotId, isUsed, now, onToggle }: RowRoastProps) {
  if (!roast) {
    return (
      <p className="row-roast">
        No roast is written down. <Link href={`/lots/${lotId}/roast`}>Write it down</Link>
      </p>
    );
  }
  if (!isUsed) {
    return (
      <p className="row-roast">
        The report will not say how it was roasted.{' '}
        <button type="button" onClick={onToggle}>
          Use the newest roast
        </button>
      </p>
    );
  }
  const { state, title, text } = judgeSample(roast, now);
  return (
    <p className="row-roast" data-state={state}>
      <strong>{title}.</strong> {sayRoasted(roast, now)}. {state !== 'ready' && text}{' '}
      <button type="button" onClick={onToggle}>
        It is another roast
      </button>
    </p>
  );
}
