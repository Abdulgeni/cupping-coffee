import { LABELS_ON_PAGE, type LotDetail } from '@addis/contracts';
import { findNote, noteColors } from '@addis/protocols';
import Link from 'next/link';
import { dateOf, lotFacts, noteNames, plural, seedOf } from '@/lib/words';
import { Bowl } from './bowl';
import { Dots } from './dots';
import { EcxGrade } from './ecx-grade';
import { GreenBeans } from './green-beans';
import { LotDecision } from './lot-decision';
import { MoveLot } from './move-lot';
import { SampleRoasts } from './sample-roasts';

const LABEL_PAGES = [1, 2, 3, 5];

type Cupping = LotDetail['cuppings'][number];
const isScored = (cupping: Cupping): cupping is Cupping & { average: number } =>
  cupping.average !== null;

type Props = { lot: LotDetail; mayDecide: boolean };

export function LotPage({ lot, mayDecide }: Props) {
  const scored = lot.cuppings.filter(isScored);
  const latest = scored[0];
  const notes = latest?.notes.slice(0, 5) ?? [];
  return (
    <div className="page coffee">
      <section className="coffee-score">
        <Bowl
          seed={seedOf(lot.id)}
          pixels={560}
          colors={noteColors(notes.map((note) => note.id))}
        />
        {latest ? (
          <>
            <strong>{latest.average.toFixed(2)}</strong>
            <p>
              Latest score, from {plural(latest.cuppers, 'blind cupper')} on{' '}
              {dateOf(latest.revealedAt)}
            </p>
          </>
        ) : (
          <p className="no-score">Not cupped yet</p>
        )}
        {notes.length > 0 && (
          <ul className="note-list">
            {notes.map(({ id }) => (
              <li key={id}>
                <i style={{ background: findNote(id)?.color }} />
                {findNote(id)?.name}
              </li>
            ))}
          </ul>
        )}
        {!lot.isAway && (
          <Link href={`/sessions/new?lot=${lot.id}`} className="button">
            Cup this lot
          </Link>
        )}
        <MoveLot id={lot.id} isAway={lot.isAway} />
      </section>
      <section>
        <LotDecision lot={lot} mayDecide={mayDecide} />
        <div className="page-head">
          <h2>About this lot</h2>
          <Link href={`/lots/${lot.id}/edit`} className="to-panel">
            Change
          </Link>
        </div>
        <dl className="facts">
          {lotFacts(lot).map(([name, value]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <GreenBeans lot={lot} />
        <SampleRoasts lot={lot} />
        <EcxGrade lot={lot} />
        <h2>Every cupping</h2>
        <History cuppings={lot.cuppings} />
        <h2 className="labels-title">Labels for sample bags</h2>
        <p className="hint">
          A PDF for A4 paper or sticker paper. Each label shows the name of the coffee, so keep the
          bags away from a blind table.
        </p>
        <form className="labels" action={`/api/v1/lots/${lot.id}/labels`}>
          <div className="field">
            <label htmlFor="count">How many?</label>
            <select id="count" name="count" defaultValue={LABELS_ON_PAGE}>
              {LABEL_PAGES.map((pages) => (
                <option key={pages} value={pages * LABELS_ON_PAGE}>
                  {pages * LABELS_ON_PAGE} labels, {plural(pages, 'A4 page')}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className="button outline">
            Download the labels
          </button>
        </form>
      </section>
    </div>
  );
}

function History({ cuppings }: { cuppings: Cupping[] }) {
  if (cuppings.length === 0) {
    return <p className="hint">Tables appear here after their reveal.</p>;
  }
  const averages = cuppings.filter(isScored).map((cupping) => cupping.average);
  const low = Math.floor(Math.min(...averages)) - 1;
  const high = Math.min(100, Math.ceil(Math.max(...averages)) + 1);
  return (
    <>
      <p className="hint">
        Newest first.
        {averages.length > 0 && ` The dot shows the panel average, from ${low} to ${high}.`}
      </p>
      <ol className="history">
        {cuppings.map(({ coffeeId, sessionId, sessionName, revealedAt, form, ...cupping }) => (
          <li key={coffeeId}>
            <div>
              <h3>
                {sessionId ? (
                  <Link href={`/sessions/${sessionId}/coffees/${coffeeId}`}>{sessionName}</Link>
                ) : (
                  sessionName
                )}
              </h3>
              <p>
                {dateOf(revealedAt)}, {plural(cupping.cuppers, 'blind cupper')}, {form.name}
              </p>
              {cupping.notes.length > 0 && (
                <p>{noteNames(cupping.notes.slice(0, 5).map((note) => note.id))}</p>
              )}
            </div>
            {cupping.average === null ? (
              <span />
            ) : (
              <Dots
                low={low}
                high={high}
                dots={[{ id: coffeeId, value: cupping.average, isOpen: false }]}
              />
            )}
            <strong>{cupping.average?.toFixed(2) ?? '\u2013'}</strong>
          </li>
        ))}
      </ol>
    </>
  );
}
