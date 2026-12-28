import { TABLE_KINDS } from '@addis/contracts';
import type { Metadata } from 'next';
import Link from 'next/link';
import { GuestEntry, LeaveTable } from '@/components/guest-entry';
import { PageTop } from '@/components/page-top';
import { Results } from '@/components/results';
import { Split } from '@/components/split';
import { currentMember, getGuestTable, getResults, getSession } from '@/lib/api';
import { plural } from '@/lib/words';
import lab from '@/photos/lab.jpg';
import table from '@/photos/table.jpg';
import '../lab.css';

export const metadata: Metadata = { title: 'Guest' };

/** The only page of a guest: the link lands here, and so does every way back from scoring. */
export default async function GuestPage() {
  const member = await currentMember();
  if (member && !member.isGuest) {
    return (
      <Split photo={table} alt="Bowls of coffee on a cupping table" theme="light">
        <h1>You are signed in</h1>
        <p>
          This link is for a guest from outside the lab. You are signed in as {member.name}, so open
          the table from your sessions instead.
        </p>
        <Link href="/sessions" className="button">
          Go to the sessions
        </Link>
      </Split>
    );
  }
  const sessionId = member ? await getGuestTable() : null;
  const session = sessionId ? await getSession(sessionId) : null;
  if (!member || !session) {
    return (
      <Split photo={table} alt="Bowls of coffee on a cupping table" theme="light">
        <GuestEntry />
      </Split>
    );
  }

  if (session.status === 'revealed') {
    return (
      <main className="guest-results">
        <PageTop photo={lab} focus="50% 74%" title={session.name} lead="The results">
          <LeaveTable />
        </PageTop>
        <Results results={await getResults(session.id)} sessionId={session.id} isGuest />
      </main>
    );
  }

  const total = session.coffees.length;
  const left = session.mySheets?.filter((sheet) => sheet.total === null).length ?? 0;
  const kind = TABLE_KINDS.find(({ id }) => id === session.kind);
  return (
    <Split photo={table} alt="Bowls of coffee on a cupping table" theme="light">
      <h1>Welcome, {member.name}</h1>
      <p>
        You are a guest at <strong>{session.name}</strong>: {plural(total, 'coffee')} on the{' '}
        {session.protocol.name} form.{' '}
        {session.kind === 'open'
          ? 'Everybody sees the names at this table.'
          : 'The names stay hidden until the reveal.'}
      </p>
      {kind && session.kind !== 'blind' && <p className="hint">{kind.name} table.</p>}
      {left > 0 ? (
        <div className="guest-actions">
          <Link href={`/sessions/${session.id}/score`} className="button">
            {left === total ? 'Score the coffees' : `Score ${plural(left, 'coffee')}`}
          </Link>
          {session.recipe && (
            <Link href={`/sessions/${session.id}/clock`} className="button outline">
              Open the table clock
            </Link>
          )}
        </div>
      ) : (
        <p className="notice">
          Your sheets are locked. Thank you. The results appear here when the host reveals them.
        </p>
      )}
      <p className="hint">
        Every tap is saved by itself. You can close this page and come back with the same link until
        the reveal, and for two weeks after it.
      </p>
      <LeaveTable />
    </Split>
  );
}
