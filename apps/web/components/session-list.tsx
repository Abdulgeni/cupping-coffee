import type { SessionSummary } from '@addis/contracts';
import Link from 'next/link';
import { dayOf, plural } from '@/lib/words';
import { Icon } from './icon';

function stateOf(session: SessionSummary): string {
  if (session.status === 'revealed') return 'Results are ready';
  if (session.mineLeft) return `You have ${plural(session.mineLeft, 'coffee')} to score`;
  if (session.locked === session.expected) {
    return session.isHost ? 'Ready to reveal' : 'Waiting for the reveal';
  }
  return 'The panel is scoring';
}

/** One line for each table. */
export function SessionList({ sessions }: { sessions: SessionSummary[] }) {
  return (
    <ul className="rows sessions">
      {sessions.map((session) => (
        <li key={session.id} data-open={session.status === 'scoring'}>
          <Link href={`/sessions/${session.id}`}>
            <span className="row-name">
              <strong>{session.name}</strong>
              <small>
                {dayOf(session.createdAt)}, {plural(session.coffees, 'coffee')}
              </small>
            </span>
            <span className="row-state">{stateOf(session)}</span>
            <span className="row-progress">
              <span className="bar">
                <i style={{ width: `${(session.locked / (session.expected || 1)) * 100}%` }} />
              </span>
              <small>
                {session.locked} of {session.expected} sheets locked
              </small>
            </span>
            <Icon name="forward" size={20} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
