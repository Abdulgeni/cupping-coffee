import { categoryName, isDue, type SessionSummary, TABLE_KINDS } from '@addis/contracts';
import Link from 'next/link';
import { dayOf, momentOf, plural } from '@/lib/words';
import { Icon } from './icon';

function stateOf(session: SessionSummary): string {
  if (session.status === 'revealed') return 'Results are ready';
  if (session.locked === 0 && !isDue(session.heldAt, Date.now())) return 'Planned';
  if (session.waitsForCodes) {
    return session.isHelper ? 'You put the codes on' : 'Waiting for the codes';
  }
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
                {session.heldAt ? momentOf(session.heldAt) : dayOf(session.createdAt)},{' '}
                {plural(session.coffees, 'coffee')}
              </small>
              <small>
                {[
                  session.category && categoryName(session.category),
                  session.kind !== 'blind' &&
                    `${TABLE_KINDS.find(({ id }) => id === session.kind)?.name} table`,
                ]
                  .filter(Boolean)
                  .join(', ')}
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
