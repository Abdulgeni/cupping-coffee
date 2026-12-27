import { type Described, levelOf, MAX_STRENGTH, STRENGTHS, sayDescribed } from '@addis/contracts';
import { cornerOf, shapeOf } from '@/lib/taste-shape';
import { plural } from '@/lib/words';
import { Dots } from './dots';

const RADIUS = 100;

type Dot = { cupperId: string; strengths: Record<string, number>; isOpen: boolean };

/** How strong a coffee is in each part. A big shape is a strong coffee, not a better one. */
export function TasteShape({ described, cuppers }: { described: Described; cuppers: Dot[] }) {
  const { strengths } = described;
  const words = sayDescribed(described);
  return (
    <section className="taste">
      <h2>How strong it is</h2>
      <p className="hint">
        From 0 to {MAX_STRENGTH}, the average of {plural(described.cuppers, 'blind cupper')}. Strong
        is not better, and this never changes the score.
      </p>
      <div className="taste-card">
        <svg viewBox="-180 -128 360 252" aria-hidden="true">
          {[5, 10, 15].map((ring) => (
            <polygon
              key={ring}
              className="ring"
              points={shapeOf(Object.fromEntries(STRENGTHS.map(({ id }) => [id, ring])), RADIUS)}
            />
          ))}
          {STRENGTHS.map(({ id, name }, index) => {
            const end = cornerOf(index, MAX_STRENGTH, RADIUS);
            const word = cornerOf(index, MAX_STRENGTH, RADIUS + 14);
            const anchor = Math.abs(word.x) < 5 ? 'middle' : word.x > 0 ? 'start' : 'end';
            return (
              <g key={id}>
                <line x2={end.x} y2={end.y} />
                <text x={word.x} y={word.y + 4} textAnchor={anchor}>
                  {name}
                </text>
              </g>
            );
          })}
          <polygon className="shape" points={shapeOf(strengths, RADIUS)} />
        </svg>
        {words && <p>{words}</p>}
      </div>
      <ul className="profile">
        {STRENGTHS.map(({ id, name }) => {
          const strength = strengths[id];
          return (
            <li key={id}>
              <span>{name}</span>
              <Dots
                low={0}
                high={MAX_STRENGTH}
                dots={cuppers.flatMap((cupper) => {
                  const value = cupper.strengths[id];
                  return value === undefined
                    ? []
                    : [{ id: cupper.cupperId, value, isOpen: cupper.isOpen }];
                })}
              />
              <strong>
                {strength?.toFixed(1) ?? '\u2013'}
                {strength !== undefined && <span className="sr">, {levelOf(strength)}</span>}
              </strong>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
