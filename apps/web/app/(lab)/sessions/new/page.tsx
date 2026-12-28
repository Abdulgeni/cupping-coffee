import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { NewSession } from '@/components/new-session';
import { PageTop } from '@/components/page-top';
import { listLots, listMembers, listProtocols, requireMember } from '@/lib/api';
import { dayOf } from '@/lib/words';
import table from '@/photos/table.jpg';

export const metadata: Metadata = { title: 'New session' };

type Props = { searchParams: Promise<{ lot?: string | string[] }> };

export default async function NewSessionPage({ searchParams }: Props) {
  const { lot } = await searchParams;
  const me = await requireMember('/sessions/new');
  if (me.role === 'cupper') redirect('/');
  const [members, protocols, lots] = await Promise.all([
    listMembers(),
    listProtocols(),
    listLots({ limit: '100' }),
  ]);
  return (
    <main>
      <PageTop photo={table} title="Set the table" back={{ href: '/sessions', name: 'Sessions' }} />
      <div className="page">
        <NewSession
          me={me}
          members={members.items}
          protocols={protocols}
          lots={lots.items.toSorted((a, b) => a.name.localeCompare(b.name))}
          firstLotId={typeof lot === 'string' ? lot : undefined}
          renderedAt={Date.now()}
          suggestedName={`${dayOf(new Date().toISOString())} table`}
        />
      </div>
    </main>
  );
}
