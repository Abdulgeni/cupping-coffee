import {
  LABELS_ON_PAGE,
  type LotDetail,
  progressOf,
  STEPS,
  type Step,
  stepOf,
} from '@addis/contracts';
import { findNote, noteColors } from '@addis/protocols';
import Link from 'next/link';
import { type LotPart, tabsOf } from '@/lib/lot-parts';
import { dateOf, lotFacts, noteNames, plural, seedOf } from '@/lib/words';
import { Bowl } from './bowl';
import { Dots } from './dots';
import { EcxGrade } from './ecx-grade';
import { GreenBeans } from './green-beans';
import { Icon, type IconName } from './icon';
import { LotDecision } from './lot-decision';
import { MoveLot } from './move-lot';
import { SampleRoasts } from './sample-roasts';

const LABEL_PAGES = [1, 2, 3, 5];

const PART_ICONS: Record<LotPart, IconName> = {
  overview: 'overview',
  green: 'lots',
  roast: 'flame',
  cup: 'sessions',
  ecx: 'medal',
  decision: 'decide',
};

type Cupping = LotDetail['cuppings'][number];
const isScored = (cupping: Cupping): cupping is Cupping & { average: number } =>
  cupping.average !== null;

type Props = { lot: LotDetail; mayDecide: boolean };

/** One lot, with its way through the lab across the top. */
export function LotPage({ lot, part, mayDecide }: Props & { part: LotPart }) {
  return (
    <>
      <nav className="lot-tabs" aria-label="Parts of this lot">
        <ul>
          {tabsOf(lot).map((tab) => (
            <li key={tab.part} data-mark={tab.mark}>
              <Link
                href={
                  tab.part === 'overview' ? `/lots/${lot.id}` : `/lots/${lot.id}?part=${tab.part}`
                }
                aria-current={tab.part === part ? 'page' : undefined}
                scroll={false}
              >
                <i aria-hidden="true">
                  <Icon name={PART_ICONS[tab.part]} size={22} />
                  {tab.mark === 'done' && (
                    <b>
                      <Icon name="check" size={11} />
                    </b>
                  )}
                </i>
                <span>
                  <strong>{tab.name}</strong>
                  {tab.says && <small>{tab.says}</small>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="page lot-part">
        {part === 'overview' && <Overview lot={lot} mayDecide={mayDecide} />}
        {part === 'green' && <GreenBeans lot={lot} />}
        {part === 'roast' && <SampleRoasts lot={lot} />}
        {part === 'cup' && <Cuppings lot={lot} />}
        {part === 'ecx' && <EcxGrade lot={lot} />}
        {part === 'decision' && <LotDecision lot={lot} mayDecide={mayDecide} />}
      </div>
    </>
  );
}

function Overview({ lot, mayDecide }: Props) {
  const latest = lot.cuppings.find(isScored);
  const notes = latest?.notes.slice(0, 5) ?? [];
  return (
    <div className="coffee">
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
        <MoveLot id={lot.id} isAway={lot.isAway} />
      </section>
      <div>
        {!lot.isAway && <NextStep lot={lot} mayDecide={mayDecide} />}
        {lot.decisions.length > 0 && <LotDecision lot={lot} mayDecide={mayDecide} isShort />}
        <section>
          <h2>About this lot</h2>
          <dl className="facts">
            {lotFacts(lot).map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <Labels lotId={lot.id} />
      </div>
    </div>
  );
}

const WHY: Record<Exclude<Step, 'done'>, string> = {
  grade: 'Count the defects in 350 g before anybody roasts a sample.',
  roast: 'Roast it the day before the table, because it has to rest 8 to 24 hours.',
  cup: 'Put it on a table under a code, so nobody knows which coffee it is.',
  decide: 'The blind score is there. Say what happens with this lot.',
};

/** The one thing that this lot waits for. */
function NextStep({ lot, mayDecide }: Props) {
  const step = stepOf(progressOf(lot));
  if (step === 'done') return null;
  const href = {
    grade: `/lots/${lot.id}/grade`,
    roast: `/lots/${lot.id}/roast`,
    cup: `/sessions/new?lot=${lot.id}`,
    decide: `/lots/${lot.id}/decide`,
  }[step];
  const isForAdmin = step === 'decide' && !mayDecide;
  return (
    <section className="next-step">
      <div>
        <h2>{isForAdmin ? 'An admin decides next' : STEPS.find(({ id }) => id === step)?.todo}</h2>
        <p>{WHY[step]}</p>
      </div>
      {!isForAdmin && (
        <Link href={href} className="button">
          Start
        </Link>
      )}
    </section>
  );
}

function Labels({ lotId }: { lotId: string }) {
  return (
    <section>
      <h2>Labels for sample bags</h2>
      <p className="hint">
        A PDF for A4 paper or sticker paper. Each label shows the name of the coffee, so keep the
        bags away from a blind table.
      </p>
      <form className="labels" action={`/api/v1/lots/${lotId}/labels`}>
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
  );
}

function Cuppings({ lot: { id, cuppings, isAway } }: { lot: LotDetail }) {
  const averages = cuppings.filter(isScored).map((cupping) => cupping.average);
  const low = Math.floor(Math.min(...averages)) - 1;
  const high = Math.min(100, Math.ceil(Math.max(...averages)) + 1);
  return (
    <section>
      <div className="page-head">
        <h2>Every cupping</h2>
        {!isAway && (
          <Link href={`/sessions/new?lot=${id}`} className="to-panel">
            {cuppings.length > 0 ? 'Cup it again' : 'Cup this lot'}
          </Link>
        )}
      </div>
      <p className="hint">
        {cuppings.length === 0
          ? 'Tables appear here after their reveal.'
          : `Newest first.${averages.length > 0 ? ` The dot shows the panel average, from ${low} to ${high}.` : ''}`}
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
                {dateOf(revealedAt)},{' '}
                {cupping.kind === 'open'
                  ? 'an open table, so it does not count'
                  : plural(cupping.cuppers, 'blind cupper')}
                , {form.name}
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
    </section>
  );
}
