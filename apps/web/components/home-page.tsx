import { type Home, type Role, STEPS, type Todo, todosOf } from '@addis/contracts';
import { noteColors } from '@addis/protocols';
import Link from 'next/link';
import { dateOf, plural } from '@/lib/words';
import { Bowl } from './bowl';
import { Icon, type IconName } from './icon';
import { SessionList } from './session-list';

/** What waits, how far the lots are, and what the lab found last. */
export function HomePage({ home, role }: { home: Home; role: Role }) {
  const todos = todosOf(home, role === 'admin', Date.now());
  return (
    <div className="page home">
      {home.lots && <Way steps={home.lots.steps} />}
      <section className="home-todos">
        <h2>Waiting for you</h2>
        {todos.length > 0 ? (
          <ul className="rows todos">
            {todos.map((todo) => (
              <TodoRow key={`${todo.kind}-${idOf(todo)}`} todo={todo} />
            ))}
          </ul>
        ) : (
          <p className="calm">Nothing waits for you.</p>
        )}
      </section>
      <section className="home-tables">
        <div className="page-head">
          <h2>Open tables</h2>
          <Link href="/sessions" className="to-panel">
            All sessions
          </Link>
        </div>
        {home.tables.length > 0 ? (
          <SessionList sessions={home.tables} />
        ) : (
          <p className="calm">
            {role === 'cupper'
              ? 'No table is open. Your judge will add you to one.'
              : 'No table is open. Set one, and the panel can start.'}
          </p>
        )}
      </section>
      {home.latest.length > 0 && <Latest coffees={home.latest} />}
    </div>
  );
}

const idOf = (todo: Todo) => (todo.kind === 'decide' ? todo.lotId : todo.sessionId);

function sayTodo(todo: Todo): { icon: IconName; href: string; title: string; text: string } {
  switch (todo.kind) {
    case 'swap':
      return {
        icon: 'swap',
        href: `/sessions/${todo.sessionId}`,
        title: 'Put the codes on',
        text: `${todo.name}. Nobody can score before that.`,
      };
    case 'score':
      return {
        icon: 'score',
        href: `/sessions/${todo.sessionId}/score`,
        title: `Score ${plural(todo.left, 'coffee')}`,
        text: todo.name,
      };
    case 'ask':
      return {
        icon: 'ask',
        href: `/sessions/${todo.sessionId}`,
        title: `${plural(todo.count, 'locked sheet')} to open again`,
        text: todo.name,
      };
    case 'reveal':
      return {
        icon: 'reveal',
        href: `/sessions/${todo.sessionId}`,
        title: 'Reveal the names',
        text: `${todo.name}. Every sheet is locked.`,
      };
    case 'decide':
      return {
        icon: 'decide',
        href: `/lots/${todo.lotId}/decide`,
        title: `Decide about ${todo.name}`,
        text: `Blind score ${todo.average.toFixed(2)}`,
      };
  }
}

function TodoRow({ todo }: { todo: Todo }) {
  const { icon, href, title, text } = sayTodo(todo);
  return (
    <li>
      <Link href={href}>
        <span className="row-icon">
          <Icon name={icon} />
        </span>
        <span className="row-name">
          <strong>{title}</strong>
          <small>{text}</small>
        </span>
        <Icon name="forward" size={20} />
      </Link>
    </li>
  );
}

/** How many lots in the store wait for each step. */
function Way({ steps }: { steps: NonNullable<Home['lots']>['steps'] }) {
  const total = Object.values(steps).reduce((sum, value) => sum + value, 0);
  if (total === 0) {
    return (
      <section className="way-empty notice">
        <p>
          There are no lots in the store yet. Add one, and follow it from the beans to the decision.
        </p>
        <Link href="/lots/new" className="button">
          Add a lot
        </Link>
      </section>
    );
  }
  return (
    <section className="way" aria-label="The lots in the store">
      <ol>
        {STEPS.map(({ id, list }) => (
          <li key={id} data-some={steps[id] > 0}>
            <Link href={`/lots?step=${id}`}>
              <strong>{steps[id]}</strong>
              {list}
            </Link>
          </li>
        ))}
        <li data-end="true">
          <Link href="/lots?step=done">
            <strong>{steps.done}</strong>
            Decided
          </Link>
        </li>
      </ol>
    </section>
  );
}

function Latest({ coffees }: { coffees: Home['latest'] }) {
  return (
    <section className="home-latest">
      <h2>Latest coffees</h2>
      <ul>
        {coffees.map(
          ({ coffeeId, sessionId, sessionName, identity, average, notes, revealedAt }, i) => (
            <li key={coffeeId}>
              <Link href={`/sessions/${sessionId}/coffees/${coffeeId}`}>
                <Bowl
                  seed={i + 3}
                  pixels={260}
                  colors={noteColors(notes.slice(0, 5).map(({ id }) => id))}
                />
                <strong>{average.toFixed(2)}</strong>
                <span>{identity.name}</span>
                <small title={sessionName}>{dateOf(revealedAt)}</small>
              </Link>
            </li>
          ),
        )}
      </ul>
    </section>
  );
}
