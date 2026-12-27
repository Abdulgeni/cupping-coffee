'use client';

import { type Description, MAX_STRENGTH, type Strength } from '@addis/contracts';
import type { Protocol, Section } from '@addis/protocols';
import type { SheetAction, SheetState } from '@/lib/sheet-state';
import { DescribingWords, StrengthSlider } from './strength';

type ScaleSection = Extract<Section, { kind: 'scale' }>;
type Change = (action: SheetAction) => void;

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
const range = (from: number, to: number, step: number) =>
  Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
const show = (value: number, step: number) => (step < 1 ? value.toFixed(2) : String(value));

/** The ratings and the cups of one form, whatever the form is. */
export function SheetEditor(props: {
  protocol: Protocol;
  state: SheetState;
  change: Change;
  /** Only at a table where the coffees are described. */
  describe?: { description: Description; onChange: (description: Description) => void };
}) {
  const { protocol, state, change, describe } = props;
  const strengthOf = (id: string) => describe?.description.strengths[id as Strength];
  const { sheet } = state;
  const scales = protocol.sections.filter((s) => s.kind === 'scale');
  const checks = protocol.sections.filter((s) => s.kind === 'cupCheck');
  const active = scales.find((s) => s.id === state.active) ?? scales[0];
  return (
    <>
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
              {describe && section.id !== 'overall' && (
                <i data-empty={strengthOf(section.id) === undefined || undefined}>
                  <b
                    style={{
                      inlineSize: `${((strengthOf(section.id) ?? 0) / MAX_STRENGTH) * 100}%`,
                    }}
                  />
                  <span className="sr">
                    {strengthOf(section.id) === undefined
                      ? 'Strength not rated'
                      : `Strength ${strengthOf(section.id)}`}
                  </span>
                </i>
              )}
            </button>
          ))}
        </div>
        {active && (
          <Rating
            section={active}
            value={sheet.ratings[active.id]}
            words={protocol.ratingWords}
            describe={active.id === 'overall' ? undefined : describe}
            onRate={(value, advance) =>
              change({ type: 'rate', section: active.id, value, advance })
            }
          />
        )}
      </section>

      <section aria-label="Cups">
        <Cups protocol={protocol} checks={checks} state={sheet} change={change} />
      </section>
    </>
  );
}

function Rating(props: {
  section: ScaleSection;
  value: number | undefined;
  words: string[] | undefined;
  describe: Parameters<typeof SheetEditor>[0]['describe'];
  onRate: (value: number, advance: boolean) => void;
}) {
  const { section, value, words, describe, onRate } = props;
  const quarters = section.step < 1;
  const whole = value === undefined ? undefined : Math.floor(value);
  const main = range(section.min, section.max, quarters ? 1 : section.step);
  const word = value === undefined ? 'How good is it?' : words?.[main.indexOf(value)];

  return (
    <div className="rating">
      <div className="rating-head">
        <h2>{section.label}</h2>
        {!describe && <span aria-live="polite">{word}</span>}
      </div>
      {describe && (
        <>
          <StrengthSlider
            key={section.id}
            section={section.id}
            label={section.label}
            {...describe}
          />
          <div className="rating-line">
            <span>How good is it?</span>
            <span aria-live="polite">{value === undefined ? '' : word}</span>
          </div>
        </>
      )}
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
      {describe && <DescribingWords section={section.id} {...describe} />}
    </div>
  );
}

function Cups(props: {
  protocol: Protocol;
  checks: Extract<Section, { kind: 'cupCheck' }>[];
  state: SheetState['sheet'];
  change: Change;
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
