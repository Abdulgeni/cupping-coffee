import { MOST_COMPARED, STEPS, StepSchema } from '@addis/contracts';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Find } from '@/components/find';
import { Icon } from '@/components/icon';
import { LotList } from '@/components/lot-list';
import { PageTop } from '@/components/page-top';
import { getHome, listLots, requireMember } from '@/lib/api';
import { linkTo, one, type Search } from '@/lib/search';
import photo from '@/photos/lots.jpg';

export const metadata: Metadata = { title: 'Coffee lots' };

export default async function LotsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const member = await requireMember('/lots');
  if (member.role === 'cupper') redirect('/');
  const search = await searchParams;
  const find = one(search.find).trim().slice(0, 80);
  const away = one(search.away) === 'yes' ? 'yes' : '';
  const step = away ? '' : (StepSchema.safeParse(one(search.step)).data ?? '');
  const before = one(search.before);
  const [{ items, nextCursor }, { lots }] = await Promise.all([
    listLots({
      limit: '20',
      find,
      away: away || 'no',
      ...(step && { step }),
      ...(before && { cursor: before }),
    }),
    getHome(),
  ]);
  const link = (change: Record<string, string>) => linkTo('/lots', { find, away, step, ...change });
  const steps = [...STEPS.map(({ id, list }) => [id, list] as const), ['done', 'Decided'] as const];
  const inStore = Object.values(lots?.steps ?? {}).reduce((sum, value) => sum + value, 0);

  return (
    <main>
      <PageTop photo={photo} focus="50% 62%" title="Coffee lots">
        <Link href="/lots/new" className="button">
          <Icon name="plus" size={20} />
          Add a lot
        </Link>
      </PageTop>
      <div className="page">
        <div className="tools">
          <nav className="tabs" aria-label="Which lots">
            <Link
              href={link({ step: '', away: '' })}
              aria-current={!step && !away ? 'page' : undefined}
            >
              In the store <small>{inStore}</small>
            </Link>
            {steps.map(([id, name]) => (
              <Link
                key={id}
                href={link({ step: id, away: '' })}
                aria-current={step === id ? 'page' : undefined}
              >
                {name} <small>{lots?.steps[id] ?? 0}</small>
              </Link>
            ))}
            <Link href={link({ step: '', away: 'yes' })} aria-current={away ? 'page' : undefined}>
              Put away
            </Link>
          </nav>
          <Find
            action="/lots"
            find={find}
            label="Find a lot"
            placeholder="Name, region or station"
            keep={{ away, step }}
          />
        </div>
        {items.length > 0 ? (
          <form className="compare-form" action="/lots/compare">
            <LotList lots={items} />
            <div className="compare-bar">
              <p>Choose two to {MOST_COMPARED} lots to see them next to each other.</p>
              <button type="submit" className="button">
                Compare them
              </button>
            </div>
          </form>
        ) : (
          <p className="notice">
            {find
              ? `Nothing found for \u201c${find}\u201d.`
              : away
                ? 'No lot is put away.'
                : step
                  ? 'No lot waits for this step.'
                  : 'No lots yet. Add your first one, and every cupping builds its history.'}
          </p>
        )}
        <p className="pager">
          {before && <Link href={link({})}>Newest lots</Link>}
          {nextCursor && <Link href={link({ before: nextCursor })}>Older lots</Link>}
          {inStore > 0 && (
            <a href="/api/v1/sheets/lots" className="save" download>
              <Icon name="save" size={20} />
              Download all lots for Excel
            </a>
          )}
        </p>
      </div>
    </main>
  );
}
