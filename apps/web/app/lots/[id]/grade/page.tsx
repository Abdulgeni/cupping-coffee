import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { GradeForm } from '@/components/grade-form';
import { PhotoHeader } from '@/components/photo-header';
import { getLot, requireMember } from '@/lib/api';
import photo from '@/photos/lots.jpg';

export const metadata: Metadata = { title: 'Grade the green beans' };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function GradePage({ params, searchParams }: Props) {
  const { id } = await params;
  const isCorrection = (await searchParams).correct !== undefined;
  const home = `/lots/${encodeURIComponent(id)}`;
  const member = await requireMember(`${home}/grade`);
  if (member.role === 'cupper') redirect('/');
  const lot = await getLot(id);
  if (!lot) notFound();
  const from = isCorrection ? lot.gradings[0]?.green : undefined;
  return (
    <main>
      <PhotoHeader
        photo={photo}
        focus="50% 62%"
        title={from ? 'Correct the grading' : 'Grade the green beans'}
        lead={from ? `${lot.name}. The old one stays in the history.` : lot.name}
      >
        <Link href={home}>Back to the lot</Link>
      </PhotoHeader>
      <div className="page">
        <GradeForm lotId={lot.id} from={from} />
      </div>
    </main>
  );
}
