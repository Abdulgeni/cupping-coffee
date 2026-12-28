import { type SessionResults, seedOfCode } from '@addis/contracts';
import { noteColors } from '@addis/protocols';
import Image from 'next/image';
import Link from 'next/link';
import { dateOf, describeCoffee, noteNames } from '@/lib/words';
import podium from '@/photos/podium.jpg';
import { Bowl } from './bowl';
import { Dots } from './dots';
import { Icon } from './icon';

type Coffee = SessionResults['coffees'][number];

const PLACES = ['First', 'Second', 'Third'];
const numbers = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const inWords = (n: number) => numbers[n] ?? String(n);
const topNotes = (coffee: Coffee) => coffee.notes.slice(0, 5).map((note) => note.id);
const averageOf = (coffee: Coffee) => coffee.average?.toFixed(2) ?? '\u2013';

export function Results({ results, sessionId }: { results: SessionResults; sessionId: string }) {
  const { coffees, cuppers } = results;
  const winner = coffees[0];
  const notBlind = cuppers.filter((cupper) => !cupper.isBlind);
  const totals = coffees.flatMap((coffee) => coffee.scores.map((score) => score.total));
  const low = Math.floor(Math.min(...totals)) - 1;
  const high = Math.min(100, Math.ceil(Math.max(...totals)) + 1);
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
        <div className="page-head">
          <h2>Every coffee</h2>
          <a href={`/api/v1/sheets/sessions/${sessionId}`} className="to-panel save" download>
            <Icon name="save" size={20} />
            Download the scores for Excel
          </a>
        </div>
        {results.kind === 'open' && (
          <p className="notice">
            Everybody knew the names at this table, so its scores do not count for a lot or for the
            panel agreement.
          </p>
        )}
        <p className="hint">
          The big number is the panel average. The dots show each cupper, from {low} to {high}. Open
          a coffee for its profile and PDF report.
        </p>
        <ol className="ranking">
          {coffees.map((coffee, index) => (
            <li key={coffee.id}>
              <Bowl
                seed={seedOfCode(coffee.code)}
                pixels={200}
                colors={noteColors(topNotes(coffee))}
                className="ranking-bowl"
              />
              <div className="ranking-name">
                <h3>
                  <Link href={`/sessions/${sessionId}/coffees/${coffee.id}`}>
                    {coffee.identity.name}
                  </Link>
                </h3>
                <p>
                  <span className="sr">{PLACES[index] ?? `Number ${index + 1}`}. </span>
                  Code {coffee.code}. {describeCoffee(coffee.identity)}
                </p>
                {coffee.notes.length > 0 && <p>{noteNames(topNotes(coffee))}</p>}
              </div>
              <strong>{averageOf(coffee)}</strong>
              <div className="spread">
                <Dots
                  low={low}
                  high={high}
                  dots={coffee.scores.map(({ cupperId, total }) => ({
                    id: cupperId,
                    value: total,
                    isOpen: notBlind.some((cupper) => cupper.id === cupperId),
                  }))}
                />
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
        {results.corrections.length > 0 && <Corrections results={results} />}
      </section>
    </>
  );
}

/** The record of every sheet that was changed after its lock. */
function Corrections({ results: { corrections, coffees, cuppers } }: { results: SessionResults }) {
  return (
    <section className="corrected">
      <h2>Corrected after locking</h2>
      <p className="hint">These sheets were opened again before the names were known.</p>
      <ul>
        {corrections.map(
          ({ id, coffeeId, cupperId, reason, before, after, openedBy, openedAt }) => {
            const coffee = coffees.find((c) => c.id === coffeeId);
            return (
              <li key={id}>
                <strong>
                  {cuppers.find((c) => c.id === cupperId)?.name}, {coffee?.code}
                </strong>
                <span>
                  {after === null
                    ? `${before.toFixed(2)} before, and not locked again, so it does not count`
                    : `${before.toFixed(2)} before, ${after.toFixed(2)} after`}
                </span>
                <p>
                  {'\u201c'}
                  {reason}
                  {'\u201d'} Opened{openedBy && ` by ${openedBy}`} on {dateOf(openedAt)}.
                </p>
              </li>
            );
          },
        )}
      </ul>
    </section>
  );
}
