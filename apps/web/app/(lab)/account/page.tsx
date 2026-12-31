import type { Metadata } from 'next';
import { ChangePassword } from '@/components/change-password';
import { GetApp } from '@/components/get-app';
import { PageTop } from '@/components/page-top';
import { requireMember } from '@/lib/api';
import photo from '@/photos/steam.jpg';

export const metadata: Metadata = { title: 'Your account' };

export default async function AccountPage() {
  const member = await requireMember('/account');
  return (
    <main>
      <PageTop photo={photo} focus="50% 36%" isCup title="Your account" lead={member.email} />
      <div className="page account">
        <ChangePassword email={member.email} />
        <GetApp />
      </div>
    </main>
  );
}
