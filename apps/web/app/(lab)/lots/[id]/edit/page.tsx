import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { LotForm } from '@/components/lot-form';
import { PageTop } from '@/components/page-top';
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
      <PageTop
        photo={photo}
        focus="50% 62%"
        title="Change the lot"
        lead="Old results and codes stay as they were."
        back={{ href: home, name: lot.name }}
      />
      <div className="page">
        <LotForm lot={lot} harvestNow={harvestOf(new Date())} />
      </div>
    </main>
  );
}
