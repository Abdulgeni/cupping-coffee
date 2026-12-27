import { weigh } from '@addis/contracts';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { DecideForm } from '@/components/decide-form';
import { PhotoHeader } from '@/components/photo-header';
import { getLot, requireMember } from '@/lib/api';
import photo from '@/photos/lots.jpg';

export const metadata: Metadata = { title: 'Decide about a lot' };

export default async function DecidePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const home = `/lots/${encodeURIComponent(id)}`;
  const member = await requireMember(`${home}/decide`);
  if (member.role === 'cupper') redirect('/');
  if (member.role !== 'admin') redirect(home);
  const lot = await getLot(id);
  if (!lot) notFound();
  return (
    <main>
      <PhotoHeader photo={photo} focus="50% 62%" title="Decide about this lot" lead={lot.name}>
        <Link href={home}>Back to the lot</Link>
      </PhotoHeader>
      <div className="page">
        <DecideForm lotId={lot.id} {...weigh(lot)} />
      </div>
    </main>
  );
}
