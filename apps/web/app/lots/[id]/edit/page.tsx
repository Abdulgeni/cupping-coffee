import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { LotForm } from '@/components/lot-form';
import { PhotoHeader } from '@/components/photo-header';
import { getLot, requireMember } from '@/lib/api';
import { harvestOf } from '@/lib/words';
import photo from '@/photos/lots.jpg';

export const metadata: Metadata = { title: 'Change a lot' };

export default async function EditLotPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const home = `/lots/${encodeURIComponent(id)}`;
  const member = await requireMember(`${home}/edit`);
  if (member.role === 'cupper') redirect('/');
  const lot = await getLot(id);
  if (!lot) notFound();
  return (
    <main>
      <PhotoHeader
        photo={photo}
        focus="50% 62%"
        title={lot.name}
        lead="Old results and codes stay as they were."
      >
        <Link href={home}>Back to the lot</Link>
      </PhotoHeader>
      <div className="page">
        <LotForm lot={lot} harvestNow={harvestOf(new Date())} />
      </div>
    </main>
  );
}
