import { FACTS, type Facts, factCells } from '@addis/contracts';

/** What the lab knows about a lot, side by side. */
export function FactCells({ facts }: { facts: Facts }) {
  return (
    <dl className="fact-cells" aria-live="polite">
      {factCells(facts).map(({ fact, value, note, isBad }) => (
        <div key={fact} data-none={facts[fact] === null || undefined} data-bad={isBad || undefined}>
          <dt>{FACTS[fact]}</dt>
          <dd>
            <strong>{value}</strong>
            {note}
          </dd>
        </div>
      ))}
    </dl>
  );
}
