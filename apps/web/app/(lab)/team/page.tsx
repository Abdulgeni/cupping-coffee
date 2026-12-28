import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { PageTop } from '@/components/page-top';
import { Team } from '@/components/team';
import { listInvites, listMembers, requireMember } from '@/lib/api';
import lab from '@/photos/lab.jpg';

export const metadata: Metadata = { title: 'Team' };

export default async function TeamPage() {
  const member = await requireMember('/team');
  if (member.role !== 'admin') redirect('/');
  const [members, invites] = await Promise.all([listMembers(), listInvites()]);
  return (
    <main>
      <PageTop photo={lab} focus="50% 74%" title="Your team" />
      <div className="page">
        <Team members={members.items} invites={invites.items} myId={member.id} />
        {(members.nextCursor || invites.nextCursor) && (
          <p className="hint">Only the first 100 are shown.</p>
        )}
      </div>
    </main>
  );
}
