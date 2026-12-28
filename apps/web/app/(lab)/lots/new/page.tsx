import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LotForm } from '@/components/lot-form';
import { PageTop } from '@/components/page-top';
import { requireMember } from '@/lib/api';
import { harvestOf } from '@/lib/words';
import photo from '@/photos/lots.jpg';

export const metadata: Metadata = { title: 'New lot' };

export default async function NewLotPage() {
  const member = await requireMember('/lots/new');
  if (member.role === 'cupper') redirect('/');
  return (
    <main>
      <PageTop
        photo={photo}
        focus="50% 62%"
        title="Add a lot"
        back={{ href: '/lots', name: 'Lots' }}
      />
      <div className="page">
        <LotForm harvestNow={harvestOf(new Date())} />
      </div>
    </main>
  );
}
