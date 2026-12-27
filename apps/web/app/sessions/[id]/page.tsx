import { describeRecipe, type SessionDetail } from '@addis/contracts';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { MyCorrections, OpenSheet } from '@/components/corrections';
import { HostActions } from '@/components/host-actions';
import { Live } from '@/components/live';
import { PhotoHeader } from '@/components/photo-header';
import { Results } from '@/components/results';
import { getResults, getSession, requireMember } from '@/lib/api';
import { judgeSample } from '@/lib/roast-words';
import { describeCoffee, litersOf, plural } from '@/lib/words';
import lab from '@/photos/lab.jpg';
import table from '@/photos/table.jpg';

export const metadata: Metadata = { title: 'Session' };

type Props = { params: Promise<{ id: string }> };

export default async function SessionPage({ params }: Props) {
  const { id } = await params;
  await requireMember(`/sessions/${encodeURIComponent(id)}`);
  const session = await getSession(id);
  if (!session) notFound();
  const isRevealed = session.status === 'revealed';
  return (
    <main>
      <PhotoHeader
        photo={isRevealed ? lab : table}
        focus={isRevealed ? '50% 74%' : undefined}
        title={session.name}
        lead={[
          `${session.protocol.name}, ${plural(session.coffees.length, 'coffee')}`,
          isRevealed && session.recipe && describeRecipe(session.recipe),
        ]
          .filter(Boolean)
          .join('. ')}
      >
        <Link href="/">Sessions</Link>
      </PhotoHeader>
      {isRevealed ? (
        <Results results={await getResults(id)} sessionId={id} />
      ) : (
        <Table session={session} />
      )}
    </main>
  );
}

function Table({ session }: { session: SessionDetail }) {
  const total = session.coffees.length;
  const left = session.mySheets?.filter((sheet) => sheet.total === null).length;
  return (
    <div className="page table">
      <Live session={session} />
      <section>
        <h2>On the table</h2>
        <p className="hint">
          {session.isHost
            ? 'Put each code beside its bowls. Only you can see the names.'
            : 'The names stay hidden until the reveal.'}
        </p>
        <ul className="code-cards">
          {session.coffees.map((coffee) => (
            <li key={coffee.id}>
              <strong>{coffee.code}</strong>
              {coffee.identity && (
                <span>
                  {coffee.identity.name}
                  <small>{describeCoffee(coffee.identity)}</small>
                  <SampleWarning coffee={coffee} />
                </span>
              )}
            </li>
          ))}
        </ul>
        {session.isHost && (
          <div className="print">
            <a href={`/api/v1/sessions/${session.id}/cards`} className="button outline" download>
              Download the table cards
            </a>
            <p className="hint">
              A PDF with one card for each code, without names. Cuppers scan it and start scoring
              that coffee.
            </p>
          </div>
        )}
      </section>
      <section>
        <ClockCard session={session} />
        <h2>The panel</h2>
        <ul className="panel">
          {session.cuppers.map((cupper) => (
            <li key={cupper.id}>
              <span>
                <strong>{cupper.name}</strong>
                {cupper.locked === total ? 'Done' : `${cupper.locked} of ${total} locked`}
              </span>
              <span className="bar">
                <i style={{ width: `${(cupper.locked / total) * 100}%` }} />
              </span>
              {cupper.asks.map((ask) => (
                <OpenSheet
                  key={ask.id}
                  sessionId={session.id}
                  name={cupper.name}
                  ask={ask}
                  coffees={session.coffees}
                />
              ))}
            </li>
          ))}
        </ul>
        {left !== undefined && left > 0 && (
          <Link href={`/sessions/${session.id}/score`} className="button">
            Score {left === total ? 'the coffees' : plural(left, 'coffee')}
          </Link>
        )}
        {left === 0 && !session.isHost && (
          <p className="notice">Your sheets are locked. The results appear here at the reveal.</p>
        )}
        <MyCorrections session={session} />
        {session.isHost && <HostActions session={session} />}
      </section>
    </div>
  );
}

/** What to prepare, and the way to the clock. */
function ClockCard({ session: { id, recipe, coffees, protocol } }: { session: SessionDetail }) {
  if (!recipe) return null;
  const bowls = coffees.length * protocol.cups;
  const poured = coffees.filter((coffee) => coffee.pouredAt !== null).length;
  return (
    <div className="clock-card">
      <h2>Table clock</h2>
      <p>
        {poured === 0
          ? `Prepare ${plural(bowls, 'bowl')}, ${protocol.cups} for each coffee. Each takes ${describeRecipe(recipe)}. You need ${litersOf(bowls * recipe.milliliters)} liters of water.`
          : `The water is in ${poured} of ${plural(coffees.length, 'coffee')}.`}
      </p>
      <Link href={`/sessions/${id}/clock`} className="button">
        Open the clock
      </Link>
    </div>
  );
}

/** For the host, until the water is in: a sample that is not ready. */
function SampleWarning({ coffee }: { coffee: SessionDetail['coffees'][number] }) {
  if (!coffee.roast || coffee.pouredAt) return null;
  const { state, title, text } = judgeSample(coffee.roast, Date.now());
  if (state === 'ready') return null;
  return (
    <small className="sample-warning">
      {title}. {text}
    </small>
  );
}
