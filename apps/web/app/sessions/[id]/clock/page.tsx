import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { TableClock } from '@/components/table-clock';
import { getSession, requireMember } from '@/lib/api';

export const metadata: Metadata = { title: 'Table clock' };

type Props = { params: Promise<{ id: string }> };

export default async function ClockPage({ params }: Props) {
  const { id } = await params;
  const home = `/sessions/${encodeURIComponent(id)}`;
  await requireMember(`${home}/clock`);
  const session = await getSession(id);
  if (!session) notFound();
  if (session.status === 'revealed' || !session.recipe) redirect(home);
  // The names must not even be in the page: this screen stands in front of the cuppers.
  const coffees = session.coffees.map((coffee) => ({ ...coffee, identity: null }));
  return <TableClock session={{ ...session, coffees }} renderedAt={Date.now()} />;
}
