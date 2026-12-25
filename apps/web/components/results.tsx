import type { SessionResults } from '@addis/contracts';
import { noteColors } from '@addis/protocols';
import Image from 'next/image';
import { describeCoffee, noteNames } from '@/lib/words';
import podium from '@/photos/podium.jpg';
import { Bowl } from './bowl';

type Coffee = SessionResults['coffees'][number];

const PLACES = ['First', 'Second', 'Third'];
const numbers = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const inWords = (n: number) => numbers[n] ?? String(n);
const topNotes = (coffee: Coffee) => coffee.notes.slice(0, 5).map((note) => note.id);
const averageOf = (coffee: Coffee) => coffee.average?.toFixed(2) ?? '\u2013';

export function Results({ results }: { results: SessionResults }) {
  const { coffees, cuppers } = results;
  const winner = coffees[0];
  const notBlind = cuppers.filter((cupper) => !cupper.isBlind);
  const totals = coffees.flatMap((coffee) => coffee.scores.map((score) => score.total));
  const low = Math.floor(Math.min(...totals)) - 1;
  const high = Math.min(100, Math.ceil(Math.max(...totals)) + 1);
  const at = (total: number) => `${((total - low) / (high - low)) * 100}%`;
  if (!winner) return null;

  return (
    <>
      {winner.average !== null && (
        <section className="winner" aria-label="Best coffee">
          <div className="winner-photo">
            <Image
              src={podium}
              alt=""
              fill
              priority
              sizes="(max-width: 860px) 100vw, 560px"
              quality={85}
            />
            {/* biome-ignore lint/performance/noImgElement: a small vector file gains nothing from next/image */}
            <img src="/logo-gold.svg" alt="" />
          </div>
          <div className="winner-words">
            <p>First of {inWords(coffees.length)}</p>
            <h2>{winner.identity.name}</h2>
            <p>{describeCoffee(winner.identity)}</p>
            <strong>{averageOf(winner)}</strong>
            {winner.notes.length > 0 && <p>{noteNames(topNotes(winner))}</p>}
          </div>
        </section>
      )}

      <section className="page">
        <h2>Every coffee</h2>
        <p className="hint">
          The big number is the panel average. The dots show each cupper, from {low} to {high}.
        </p>
        <ol className="ranking">
          {coffees.map((coffee, index) => (
            <li key={coffee.id}>
              <Bowl
                seed={Number(coffee.code)}
                pixels={200}
                colors={noteColors(topNotes(coffee))}
                className="ranking-bowl"
              />
              <div className="ranking-name">
                <h3>{coffee.identity.name}</h3>
                <p>
                  <span className="sr">{PLACES[index] ?? `Number ${index + 1}`}. </span>
                  Code {coffee.code}. {describeCoffee(coffee.identity)}
                </p>
                {coffee.notes.length > 0 && <p>{noteNames(topNotes(coffee))}</p>}
              </div>
              <strong>{averageOf(coffee)}</strong>
              <div className="spread">
                <div className="spread-line" aria-hidden="true">
                  {coffee.scores.map((score) => (
                    <i
                      key={score.cupperId}
                      data-blind={!notBlind.some((cupper) => cupper.id === score.cupperId)}
                      style={{ left: at(score.total) }}
                    />
                  ))}
                </div>
                <dl>
                  {cuppers.map((cupper) => {
                    const score = coffee.scores.find((s) => s.cupperId === cupper.id);
                    return (
                      <div key={cupper.id} data-blind={cupper.isBlind}>
                        <dt>{cupper.name}</dt>
                        <dd>{score?.total.toFixed(2) ?? 'Not locked'}</dd>
                      </div>
                    );
                  })}
                </dl>
              </div>
            </li>
          ))}
        </ol>
        {notBlind.length > 0 && (
          <p className="hint">
            {notBlind.map((cupper) => cupper.name).join(', ')} set this table and knew the names, so
            that score is shown with an open dot but not counted.
          </p>
        )}
      </section>
    </>
  );
}
