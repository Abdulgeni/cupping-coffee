import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { PageTop } from '@/components/page-top';
import { RoastForm } from '@/components/roast-form';
import { getLot, requireMember } from '@/lib/api';
import photo from '@/photos/lots.jpg';

export const metadata: Metadata = { title: 'Roast a sample' };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function RoastPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { id: roastId } = await searchParams;
  const home = `/lots/${encodeURIComponent(id)}`;
  const member = await requireMember(`${home}/roast`);
  if (member.role === 'cupper') redirect('/');
  const lot = await getLot(id);
  if (!lot) notFound();
  const known = lot.roasts.find((roast) => roast.id === roastId);
  if (roastId !== undefined && !known) notFound();
  return (
    <main>
      <PageTop
        photo={photo}
        focus="50% 62%"
        title={known ? 'Complete the roast' : 'Roast a sample'}
        back={{ href: `${home}?part=roast`, name: lot.name }}
      />
      <div className="page">
        <RoastForm lotId={lot.id} known={known} />
      </div>
    </main>
  );
}
