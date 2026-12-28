import { weigh } from '@addis/contracts';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { DecideForm } from '@/components/decide-form';
import { PageTop } from '@/components/page-top';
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
      <PageTop
        photo={photo}
        focus="50% 62%"
        title="Decide about this lot"
        back={{ href: `${home}?part=decision`, name: lot.name }}
      />
      <div className="page">
        <DecideForm lotId={lot.id} {...weigh(lot)} />
      </div>
    </main>
  );
}
