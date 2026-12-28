import { type SessionResults, seedOfCode } from '@addis/contracts';
import { noteColors } from '@addis/protocols';
import Image from 'next/image';
import Link from 'next/link';
import { dateOf, describeCoffee, noteNames } from '@/lib/words';
import podium from '@/photos/podium.jpg';
import { Bowl } from './bowl';
import { Dots } from './dots';
import { Icon } from './icon';
import { LeaveOut } from './leave-out';

type Coffee = SessionResults['coffees'][number];

const PLACES = ['First', 'Second', 'Third'];
const numbers = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const inWords = (n: number) => numbers[n] ?? String(n);
const topNotes = (coffee: Coffee) => coffee.notes.slice(0, 5).map((note) => note.id);
const averageOf = (coffee: Coffee) => coffee.average?.toFixed(2) ?? '\u2013';

type Props = {
  results: SessionResults;
  sessionId: string;
  /** The host can leave a cupper out, or count them again. */
  isHost?: boolean;
  /** A guest has no downloads and no coffee pages. */
  isGuest?: boolean;
};

export function Results({ results, sessionId, isHost = false, isGuest = false }: Props) {
  const { coffees, cuppers } = results;
  const winner = coffees[0];
  const notBlind = cuppers.filter((cupper) => !cupper.isBlind);
  const hostKnew = notBlind.filter((cupper) => cupper.leftOut === null);
  const leftOut = cuppers.filter((cupper) => cupper.leftOut !== null);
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
          {!isGuest && (
            <a href={`/api/v1/sheets/sessions/${sessionId}`} className="to-panel save" download>
              <Icon name="save" size={20} />
              Download the scores for Excel
            </a>
          )}
        </div>
        {results.kind === 'open' && (
          <p className="notice">
            Everybody knew the names at this table, so its scores do not count for a lot or for the
            panel agreement.
          </p>
        )}
        <p className="hint">
          The big number is the panel average. The dots show each cupper, from {low} to {high}.
          {isGuest ? '' : ' Open a coffee for its profile and PDF report.'}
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
                  {isGuest ? (
                    coffee.identity.name
                  ) : (
                    <Link href={`/sessions/${sessionId}/coffees/${coffee.id}`}>
                      {coffee.identity.name}
                    </Link>
                  )}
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
        {hostKnew.length > 0 && (
          <p className="hint">
            {hostKnew.map((cupper) => cupper.name).join(', ')} set this table and knew the names, so
            that score is shown with an open dot but not counted.
          </p>
        )}
        {leftOut.map((cupper) => (
          <p key={cupper.id} className="notice left-out-note">
            {cupper.name} is left out by {cupper.leftOut?.by}: {cupper.leftOut?.reason}. These
            scores have an open dot and count nowhere.
          </p>
        ))}
        {isHost && <WhoCounts results={results} sessionId={sessionId} />}
        {results.corrections.length > 0 && <Corrections results={results} />}
      </section>
    </>
  );
}

/** After the reveal the host can still leave a cupper out, for everybody to read. */
function WhoCounts({
  results: { cuppers },
  sessionId,
}: {
  results: SessionResults;
  sessionId: string;
}) {
  return (
    <section className="who-counts">
      <h2>Who counts</h2>
      <p className="hint">
        Leave a cupper out when their scores should not make the averages, for example while they
        train. Everybody sees who did it and why.
      </p>
      <ul className="panel">
        {cuppers.map((cupper) => (
          <li key={cupper.id}>
            <span>
              <strong>
                {cupper.name}
                {cupper.isGuest && <small className="guest-mark">Guest</small>}
              </strong>
              {cupper.leftOut ? 'Left out' : cupper.isBlind ? 'Counts' : 'Knew the names'}
            </span>
            <LeaveOut sessionId={sessionId} cupper={cupper} />
          </li>
        ))}
      </ul>
    </section>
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
