import { judgeEcx } from '@addis/contracts';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { EcxForm } from '@/components/ecx-form';
import { PageTop } from '@/components/page-top';
import { getLot, requireMember } from '@/lib/api';
import { draftOf, freshDraft } from '@/lib/ecx-draft';
import { dateOf } from '@/lib/words';
import photo from '@/photos/lots.jpg';

export const metadata: Metadata = { title: 'Work out the ECX grade' };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function EcxPage({ params, searchParams }: Props) {
  const { id } = await params;
  const isAgain = (await searchParams).from !== undefined;
  const home = `/lots/${encodeURIComponent(id)}`;
  const member = await requireMember(`${home}/ecx`);
  if (member.role === 'cupper') redirect('/');
  const lot = await getLot(id);
  if (!lot) notFound();
  const from = isAgain ? lot.ecx[0] : undefined;
  const title = !from
    ? 'Work out the ECX grade'
    : judgeEcx(from.sheet).grade === null
      ? 'Complete the ECX sheet'
      : 'Correct the ECX sheet';
  const [green] = lot.gradings;
  return (
    <main>
      <PageTop
        photo={photo}
        focus="50% 62%"
        title={title}
        lead={from ? 'The old one stays in the history.' : undefined}
        back={{ href: `${home}?part=ecx`, name: lot.name }}
      />
      <div className="page">
        <EcxForm
          lotId={lot.id}
          start={from ? draftOf(from.sheet) : freshDraft(lot)}
          {...(from ? { from: from.id } : {})}
          {...(!from && green
            ? {
                source: `What the grading of ${dateOf(green.gradedAt)} found is filled in already.`,
              }
            : {})}
        />
      </div>
    </main>
  );
}
