import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { NewSession } from '@/components/new-session';
import { PhotoHeader } from '@/components/photo-header';
import { listMembers, listProtocols, requireMember } from '@/lib/api';
import { dayOf } from '@/lib/words';
import table from '@/photos/table.jpg';

export const metadata: Metadata = { title: 'New session' };

export default async function NewSessionPage() {
  const me = await requireMember('/sessions/new');
  if (me.role === 'cupper') redirect('/');
  const [members, protocols] = await Promise.all([listMembers(), listProtocols()]);
  return (
    <main>
      <PhotoHeader photo={table} title="Set the table">
        <Link href="/">Sessions</Link>
      </PhotoHeader>
      <div className="page">
        <NewSession
          me={me}
          members={members.items}
          protocols={protocols}
          suggestedName={`${dayOf(new Date().toISOString())} table`}
        />
      </div>
    </main>
  );
}
