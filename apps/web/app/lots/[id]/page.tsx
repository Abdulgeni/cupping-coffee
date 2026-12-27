import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { LotPage } from '@/components/lot-page';
import { PhotoHeader } from '@/components/photo-header';
import { getLot, requireMember } from '@/lib/api';
import { describeLot } from '@/lib/words';
import photo from '@/photos/lots.jpg';

export const metadata: Metadata = { title: 'Lot' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const member = await requireMember(`/lots/${encodeURIComponent(id)}`);
  if (member.role === 'cupper') redirect('/');
  const lot = await getLot(id);
  if (!lot) notFound();
  return (
    <main>
      <PhotoHeader photo={photo} focus="50% 62%" title={lot.name} lead={describeLot(lot)}>
        <Link href="/lots">Lots</Link>
      </PhotoHeader>
      <LotPage lot={lot} mayDecide={member.role === 'admin'} />
    </main>
  );
}
