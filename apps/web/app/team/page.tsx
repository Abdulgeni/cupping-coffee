import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Brand } from '@/components/brand';
import { SignOut } from '@/components/sign-out';
import { CurveWide } from '@/components/split';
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
      <header className="photo-top" data-photo="lab">
        <Image src={lab} alt="" fill priority sizes="100vw" quality={85} placeholder="blur" />
        <div className="photo-top-words">
          <nav>
            <Brand />
            <Link href="/">Forms</Link>
            <SignOut />
          </nav>
          <h1>Your team</h1>
        </div>
        <CurveWide />
      </header>
      <div className="page">
        <Team members={members.items} invites={invites.items} />
        {(members.nextCursor || invites.nextCursor) && (
          <p className="hint">Only the first 100 are shown.</p>
        )}
      </div>
    </main>
  );
}
