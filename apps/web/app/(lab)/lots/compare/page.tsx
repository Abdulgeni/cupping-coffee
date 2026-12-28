import { CompareQuerySchema, MOST_COMPARED } from '@addis/contracts';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Comparison } from '@/components/comparison';
import { PageTop } from '@/components/page-top';
import { compareLots, listProtocols, requireMember } from '@/lib/api';
import { many, type Search } from '@/lib/search';
import photo from '@/photos/lots.jpg';

export const metadata: Metadata = { title: 'Compare lots' };

export default async function ComparePage({ searchParams }: { searchParams: Promise<Search> }) {
  const member = await requireMember('/lots');
  if (member.role === 'cupper') redirect('/');
  const chosen = CompareQuerySchema.safeParse({ ids: many((await searchParams).lot).join(',') });
  const found = chosen.success
    ? await Promise.all([compareLots(chosen.data.ids), listProtocols()])
    : null;
  if (found && !found[0]) notFound();
  return (
    <main>
      <PageTop
        photo={photo}
        focus="50% 62%"
        title="Compare lots"
        back={{ href: '/lots', name: 'Lots' }}
      />
      <div className="page">
        {found?.[0] ? (
          <Comparison lots={found[0].lots} protocols={found[1]} />
        ) : (
          <div className="notice">
            <p>Choose at least two lots, and at most {MOST_COMPARED}.</p>
            <Link href="/lots" className="button">
              Choose lots
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
