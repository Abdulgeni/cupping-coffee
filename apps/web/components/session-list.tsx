import type { SessionSummary } from '@addis/contracts';
import Link from 'next/link';
import { listSessions } from '@/lib/api';
import { dayOf, plural } from '@/lib/words';

export function SessionListSkeleton() {
  return (
    <div className="forms" role="status" aria-label="Loading the sessions">
      <div className="form-card skeleton" />
      <div className="form-card skeleton" />
    </div>
  );
}

function stateOf(session: SessionSummary): string {
  if (session.status === 'revealed') return 'Results are ready';
  if (session.mineLeft) return `You have ${plural(session.mineLeft, 'coffee')} to score`;
  if (session.locked === session.expected) {
    return session.isHost ? 'Ready to reveal' : 'Waiting for the reveal';
  }
  return `${session.locked} of ${session.expected} sheets locked`;
}

export async function SessionList({ cursor, mayStart }: { cursor?: string; mayStart: boolean }) {
  const { items, nextCursor } = await listSessions(cursor);
  if (items.length === 0) {
    return (
      <p className="notice">
        {mayStart
          ? 'No sessions yet. Set your first table.'
          : 'No sessions yet. Your judge will add you to one.'}
      </p>
    );
  }
  return (
    <>
      <ul className="forms">
        {items.map((session) => (
          <li key={session.id}>
            <Link
              href={`/sessions/${session.id}`}
              className="form-card"
              data-ready={session.status === 'revealed'}
            >
              <strong>{session.name}</strong>
              <span>
                {dayOf(session.createdAt)}, {plural(session.coffees, 'coffee')}
              </span>
              <em>{stateOf(session)}</em>
            </Link>
          </li>
        ))}
      </ul>
      {(cursor || nextCursor) && (
        <p className="pager">
          {cursor && <Link href="/">Newest sessions</Link>}
          {nextCursor && (
            <Link href={`/?before=${encodeURIComponent(nextCursor)}`}>Older sessions</Link>
          )}
        </p>
      )}
    </>
  );
}
