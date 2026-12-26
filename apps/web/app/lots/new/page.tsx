import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { LotForm } from '@/components/lot-form';
import { PhotoHeader } from '@/components/photo-header';
import { requireMember } from '@/lib/api';
import { harvestOf } from '@/lib/words';
import photo from '@/photos/lots.jpg';

export const metadata: Metadata = { title: 'New lot' };

export default async function NewLotPage() {
  const member = await requireMember('/lots/new');
  if (member.role === 'cupper') redirect('/');
  return (
    <main>
      <PhotoHeader photo={photo} focus="50% 62%" title="Add a lot">
        <Link href="/lots">Lots</Link>
      </PhotoHeader>
      <div className="page">
        <LotForm harvestNow={harvestOf(new Date())} />
      </div>
    </main>
  );
}
