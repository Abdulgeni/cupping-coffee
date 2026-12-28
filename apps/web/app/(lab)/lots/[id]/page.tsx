import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { LotPage } from '@/components/lot-page';
import { PageTop } from '@/components/page-top';
import { getLot, requireMember } from '@/lib/api';
import { partOf } from '@/lib/lot-parts';
import { one, type Search } from '@/lib/search';
import { describeLot } from '@/lib/words';
import photo from '@/photos/lots.jpg';

export const metadata: Metadata = { title: 'Lot' };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Search> };

export default async function Page({ params, searchParams }: Props) {
  const { id } = await params;
  const part = partOf(one((await searchParams).part));
  const home = `/lots/${encodeURIComponent(id)}`;
  const member = await requireMember(part === 'overview' ? home : `${home}?part=${part}`);
  if (member.role === 'cupper') redirect('/');
  const lot = await getLot(id);
  if (!lot) notFound();
  return (
    <main>
      <PageTop
        photo={photo}
        focus="50% 62%"
        title={lot.name}
        lead={describeLot(lot)}
        back={{ href: '/lots', name: 'Lots' }}
      >
        <Link href={`${home}/edit`} className="button quiet">
          Change the lot
        </Link>
        {!lot.isAway && (
          <Link href={`/sessions/new?lot=${encodeURIComponent(lot.id)}`} className="button">
            Cup this lot
          </Link>
        )}
      </PageTop>
      <LotPage lot={lot} part={part} mayDecide={member.role === 'admin'} />
    </main>
  );
}
