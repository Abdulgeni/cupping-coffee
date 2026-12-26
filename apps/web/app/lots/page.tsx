import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { LotList } from '@/components/lot-list';
import { PhotoHeader } from '@/components/photo-header';
import { listLots, requireMember } from '@/lib/api';
import photo from '@/photos/lots.jpg';

export const metadata: Metadata = { title: 'Coffee lots' };

type Search = Record<'find' | 'away' | 'before', string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (typeof value === 'string' ? value : '');

export default async function LotsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const member = await requireMember('/lots');
  if (member.role === 'cupper') redirect('/');
  const search = await searchParams;
  const find = one(search.find).trim().slice(0, 80);
  const away = one(search.away) === 'yes' ? 'yes' : 'no';
  const before = one(search.before);
  const { items, nextCursor } = await listLots({
    limit: '20',
    find,
    away,
    ...(before && { cursor: before }),
  });
  const link = (change: Record<string, string>) => {
    const query = Object.entries({ find, away: away === 'yes' ? 'yes' : '', ...change });
    const words = new URLSearchParams(query.filter(([, value]) => value !== ''));
    return words.size > 0 ? `/lots?${words}` : '/lots';
  };

  return (
    <main>
      <PhotoHeader photo={photo} focus="50% 62%" title="Coffee lots">
        <Link href="/">Sessions</Link>
      </PhotoHeader>
      <div className="page">
        <div className="page-head">
          <nav className="tabs" aria-label="Which lots">
            <Link href={link({ away: '' })} aria-current={away === 'no' ? 'page' : undefined}>
              In the store
            </Link>
            <Link href={link({ away: 'yes' })} aria-current={away === 'yes' ? 'page' : undefined}>
              Put away
            </Link>
          </nav>
          <form className="find" action="/lots">
            {away === 'yes' && <input type="hidden" name="away" value="yes" />}
            <input
              type="search"
              name="find"
              defaultValue={find}
              maxLength={80}
              aria-label="Find a lot"
              placeholder="Name, region or station"
            />
            <button type="submit" className="button outline">
              Find
            </button>
          </form>
          <Link href="/lots/new" className="button">
            Add a lot
          </Link>
        </div>
        {items.length > 0 ? (
          <LotList lots={items} />
        ) : (
          <p className="notice">
            {find
              ? `Nothing found for \u201c${find}\u201d.`
              : away === 'yes'
                ? 'No lot is put away.'
                : 'No lots yet. Add your first one, and every cupping builds its history.'}
          </p>
        )}
        {(before || nextCursor) && (
          <p className="pager">
            {before && <Link href={link({})}>Newest lots</Link>}
            {nextCursor && <Link href={link({ before: nextCursor })}>Older lots</Link>}
          </p>
        )}
      </div>
    </main>
  );
}
