import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { SessionScore } from '@/components/session-score';
import { getSession, requireMember } from '@/lib/api';

export const metadata: Metadata = { title: 'Scoring' };

type Props = { params: Promise<{ id: string }> };

export default async function SessionScorePage({ params }: Props) {
  const { id } = await params;
  const home = `/sessions/${encodeURIComponent(id)}`;
  const member = await requireMember(`${home}/score`);
  const session = await getSession(id);
  if (!session) notFound();
  if (session.status === 'revealed' || !session.mySheets) redirect(home);
  return <SessionScore session={session} memberId={member.id} />;
}
