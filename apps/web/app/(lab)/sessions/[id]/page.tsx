import { categoryName, describeRecipe, type SessionDetail, TABLE_KINDS } from '@addis/contracts';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChangeSession } from '@/components/change-session';
import { MyCorrections, OpenSheet } from '@/components/corrections';
import { Guests } from '@/components/guests';
import { HostActions } from '@/components/host-actions';
import { LeaveOut } from '@/components/leave-out';
import { Live } from '@/components/live';
import { PageTop } from '@/components/page-top';
import { Results } from '@/components/results';
import { Tags } from '@/components/tags';
import { getResults, getSession, requireMember } from '@/lib/api';
import { judgeSample } from '@/lib/roast-words';
import { describeCoffee, litersOf, momentOf, plural } from '@/lib/words';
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
      <PageTop
        photo={isRevealed ? lab : table}
        focus={isRevealed ? '50% 74%' : undefined}
        title={session.name}
        lead={[
          [
            TABLE_KINDS.find(({ id }) => id === session.kind)?.name,
            session.category && categoryName(session.category),
            session.protocol.name,
            plural(session.coffees.length, 'coffee'),
          ]
            .filter(Boolean)
            .join(', '),
          !isRevealed && session.heldAt && `Planned for ${momentOf(session.heldAt)}`,
          isRevealed && session.recipe && describeRecipe(session.recipe),
        ]
          .filter(Boolean)
          .join('. ')}
        back={{ href: '/sessions', name: 'Sessions' }}
      >
        {session.isHost && <ChangeSession session={session} />}
      </PageTop>
      {isRevealed ? (
        <Results results={await getResults(id)} sessionId={id} isHost={session.isHost} />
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
      <div>
        <Tags session={session} now={Date.now()} />
        <h2>On the table</h2>
        <p className="hint">{tableHint(session)}</p>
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
        {(session.isHost || session.helper?.isMe) && (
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
      </div>
      <section>
        <ClockCard session={session} />
        <h2>The panel</h2>
        <ul className="panel">
          {session.cuppers.map((cupper) => (
            <li key={cupper.id}>
              <span>
                <strong>
                  {cupper.name}
                  {cupper.isGuest && <small className="guest-mark">Guest</small>}
                </strong>
                {cupper.locked === total ? 'Done' : `${cupper.locked} of ${total} locked`}
              </span>
              <span className="bar">
                <i style={{ width: `${(cupper.locked / total) * 100}%` }} />
              </span>
              {cupper.leftOut && (
                <small className="left-out">
                  Left out by {cupper.leftOut.by}: {cupper.leftOut.reason}
                </small>
              )}
              {session.isHost && <LeaveOut sessionId={session.id} cupper={cupper} />}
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
        {session.isHost && <Guests session={session} />}
      </section>
    </div>
  );
}

function tableHint({ kind, isHost }: SessionDetail) {
  if (kind === 'open') return 'Everybody sees the names, so these scores do not count for a lot.';
  if (kind === 'double') return 'Nobody knows which name has which code until the reveal.';
  return isHost
    ? 'Put each code beside its bowls. Only you can see the names.'
    : 'The names stay hidden until the reveal.';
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
