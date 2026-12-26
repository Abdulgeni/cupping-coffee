import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { SessionScore } from '@/components/session-score';
import { getSession, requireMember } from '@/lib/api';

export const metadata: Metadata = { title: 'Scoring' };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ coffee?: string | string[] }>;
};

export default async function SessionScorePage({ params, searchParams }: Props) {
  const [{ id }, { coffee }] = await Promise.all([params, searchParams]);
  // The code on a table card asks for one coffee.
  const first = typeof coffee === 'string' ? coffee : undefined;
  const home = `/sessions/${encodeURIComponent(id)}`;
  const member = await requireMember(
    `${home}/score${first ? `?coffee=${encodeURIComponent(first)}` : ''}`,
  );
  const session = await getSession(id);
  if (!session) notFound();
  if (session.status === 'revealed' || !session.mySheets) redirect(home);
  return (
    <SessionScore
      session={session}
      memberId={member.id}
      firstCoffeeId={first}
      renderedAt={Date.now()}
    />
  );
}
