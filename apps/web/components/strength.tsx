'use client';

import {
  type Description,
  FEELS,
  levelOf,
  MAX_CHOSEN,
  MAX_STRENGTH,
  STRENGTHS,
  type Strength,
  TASTES,
} from '@addis/contracts';

type Change = (description: Description) => void;

const isStrength = (id: string): id is Strength => STRENGTHS.some((one) => one.id === id);

type Props = { section: string; label: string; description: Description; onChange: Change };

/** How strong one part is. Nothing is chosen until somebody touches the line. */
export function StrengthSlider({ section, label, description, onChange }: Props) {
  if (!isStrength(section)) return null;
  const value = description.strengths[section];
  const set = (strength: number) =>
    onChange({ ...description, strengths: { ...description.strengths, [section]: strength } });
  return (
    <div className="strength" data-empty={value === undefined || undefined}>
      <div className="rating-line">
        <span>How strong is it?</span>
        <span aria-live="polite">
          {value === undefined ? 'Touch the line' : `${value}, ${levelOf(value).toLowerCase()}`}
        </span>
      </div>
      <input
        type="range"
        min={0}
        max={MAX_STRENGTH}
        step={1}
        value={value ?? 0}
        aria-label={`How strong is the ${label.toLowerCase()}?`}
        aria-valuetext={value === undefined ? 'Not rated' : `${value}, ${levelOf(value)}`}
        style={{ '--share': (value ?? 0) / MAX_STRENGTH } as React.CSSProperties}
        onChange={(event) => set(Number(event.target.value))}
        // A touch on 0 changes nothing, but it is an answer too.
        onPointerUp={(event) => {
          if (value === undefined) set(Number(event.currentTarget.value));
        }}
        onKeyUp={(event) => {
          if (value === undefined && event.key !== 'Tab') set(Number(event.currentTarget.value));
        }}
      />
      <div className="strength-words" aria-hidden="true">
        <span>Low</span>
        <span>Medium</span>
        <span>High</span>
      </div>
    </div>
  );
}

/** The main tastes stand with the flavor, and the feeling with the mouthfeel. */
export function DescribingWords({ section, description, onChange }: Omit<Props, 'label'>) {
  if (section === 'flavor' || section === 'aftertaste') {
    return (
      <Words
        title="Main tastes of flavor and aftertaste"
        words={TASTES}
        chosen={description.tastes}
        onChange={(tastes) => onChange({ ...description, tastes })}
      />
    );
  }
  if (section === 'mouthfeel') {
    return (
      <Words
        title="How does it feel?"
        words={FEELS}
        chosen={description.feels}
        onChange={(feels) => onChange({ ...description, feels })}
      />
    );
  }
  return null;
}

type WordsProps<T extends string> = {
  title: string;
  words: readonly { id: T; name: string }[];
  chosen: T[];
  onChange: (chosen: T[]) => void;
};

function Words<T extends string>({ title, words, chosen, onChange }: WordsProps<T>) {
  const isFull = chosen.length === MAX_CHOSEN;
  return (
    <fieldset className="describing">
      <legend>
        {title} <small>Up to {MAX_CHOSEN}</small>
      </legend>
      {words.map(({ id, name }) => {
        const isChosen = chosen.includes(id);
        return (
          <button
            key={id}
            type="button"
            aria-pressed={isChosen}
            disabled={isFull && !isChosen}
            onClick={() =>
              onChange(isChosen ? chosen.filter((one) => one !== id) : [...chosen, id])
            }
          >
            {name}
          </button>
        );
      })}
    </fieldset>
  );
}
