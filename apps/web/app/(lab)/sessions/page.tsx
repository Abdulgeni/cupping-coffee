import { CATEGORIES, CategorySchema, SessionStatusSchema } from '@addis/contracts';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Find } from '@/components/find';
import { Icon } from '@/components/icon';
import { PageTop } from '@/components/page-top';
import { SessionList } from '@/components/session-list';
import { listSessions, requireMember } from '@/lib/api';
import { linkTo, one, type Search } from '@/lib/search';
import photo from '@/photos/table.jpg';

export const metadata: Metadata = { title: 'Cupping sessions' };

const TABS = [
  ['', 'All'],
  ['scoring', 'Open'],
  ['revealed', 'Finished'],
] as const;

export default async function SessionsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const member = await requireMember('/sessions');
  const search = await searchParams;
  const find = one(search.find).trim().slice(0, 80);
  const before = one(search.before);
  const status = SessionStatusSchema.safeParse(one(search.status)).data ?? '';
  const category = CategorySchema.safeParse(one(search.category)).data ?? '';
  const { items, nextCursor } = await listSessions({
    limit: '20',
    find,
    ...(status && { status }),
    ...(category && { category }),
    ...(before && { cursor: before }),
  });
  const link = (change: Record<string, string>) =>
    linkTo('/sessions', { find, status, category, ...change });
  const mayStart = member.role !== 'cupper';

  return (
    <main>
      <PageTop photo={photo} title="Cupping sessions">
        {mayStart && (
          <Link href="/sessions/new" className="button">
            <Icon name="plus" size={20} />
            New session
          </Link>
        )}
      </PageTop>
      <div className="page">
        <div className="tools">
          <nav className="tabs" aria-label="Which sessions">
            {TABS.map(([value, name]) => (
              <Link
                key={name}
                href={link({ status: value })}
                aria-current={status === value ? 'page' : undefined}
              >
                {name}
              </Link>
            ))}
          </nav>
          <Find
            action="/sessions"
            find={find}
            label="Find a session"
            placeholder="Name of the session"
            keep={{ status, category }}
          />
        </div>
        <nav className="chips" aria-label="What the sessions are for">
          {[{ id: '', name: 'Everything' }, ...CATEGORIES].map(({ id, name }) => (
            <Link
              key={name}
              href={link({ category: id })}
              aria-current={category === id ? 'page' : undefined}
            >
              {name}
            </Link>
          ))}
        </nav>
        {items.length > 0 ? (
          <SessionList sessions={items} />
        ) : (
          <p className="notice">
            {find
              ? `Nothing found for \u201c${find}\u201d.`
              : category
                ? 'No session is for this.'
                : status === 'scoring'
                  ? 'No table is open.'
                  : mayStart
                    ? 'No sessions yet. Set your first table.'
                    : 'No sessions yet. Your judge will add you to one.'}
          </p>
        )}
        {(before || nextCursor) && (
          <p className="pager">
            {before && <Link href={link({})}>Newest sessions</Link>}
            {nextCursor && <Link href={link({ before: nextCursor })}>Older sessions</Link>}
          </p>
        )}
      </div>
    </main>
  );
}
