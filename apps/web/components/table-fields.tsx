'use client';

import {
  CATEGORIES,
  type Category,
  CODE_STYLES,
  type CodeStyle,
  type Member,
  TABLE_KINDS,
  type TableKind,
} from '@addis/contracts';
import { fromLabTime, toLabTime } from '@/lib/lab-time';

export function KindFields({
  kind,
  onChange,
}: {
  kind: TableKind;
  onChange: (kind: TableKind) => void;
}) {
  return (
    <fieldset className="kinds">
      <legend>What kind of table?</legend>
      {TABLE_KINDS.map(({ id, name, text }) => (
        <label key={id}>
          <input
            type="radio"
            name="kind"
            value={id}
            checked={kind === id}
            onChange={() => onChange(id)}
          />
          <span>
            <strong>{name}</strong>
            {text}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

/** Who swaps the tags. It cannot be the person who knows the names. */
export function HelperField({ people }: { people: Member[] }) {
  return (
    <div className="field">
      <label htmlFor="helperId">Who swaps the tags for the codes?</label>
      <select id="helperId" name="helperId" defaultValue="" required>
        <option value="" disabled>
          Choose a helper
        </option>
        {people.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
      <small>
        {people.length === 0
          ? 'Nobody else is in the team yet. Invite somebody first.'
          : 'The helper never sees the names, so the helper may cup too.'}
      </small>
    </div>
  );
}

export function CodesField() {
  return (
    <div className="field">
      <label htmlFor="codes">Codes</label>
      <select id="codes" name="codes" defaultValue={CODE_STYLES[0].id}>
        {CODE_STYLES.map(({ id, name, example }) => (
          <option key={id} value={id}>
            {id === 'digits' || id === 'letters' ? `${name}, such as ${example}` : name}
          </option>
        ))}
      </select>
    </div>
  );
}

type Planned = { category: Category | null; heldAt: string | null };

export function PlanFields({ category, heldAt }: Planned) {
  return (
    <>
      <div className="field">
        <label htmlFor="category">What is it for?</label>
        <select id="category" name="category" defaultValue={category ?? ''}>
          <option value="">Not said</option>
          {CATEGORIES.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="heldAt">When?</label>
        <input
          id="heldAt"
          name="heldAt"
          type="datetime-local"
          defaultValue={heldAt ? toLabTime(heldAt) : ''}
        />
        <small>Addis Ababa time. Leave it empty if it starts now.</small>
      </div>
    </>
  );
}

export function readPlan(fields: FormData): Planned {
  return {
    category: (String(fields.get('category')) || null) as Category | null,
    heldAt: fromLabTime(String(fields.get('heldAt') ?? '')),
  };
}

export const readCodes = (fields: FormData) => String(fields.get('codes')) as CodeStyle;
