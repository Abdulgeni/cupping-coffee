import type { Metadata } from 'next';
import { Agreement } from '@/components/agreement';
import { PageTop } from '@/components/page-top';
import { getAgreement, requireMember } from '@/lib/api';
import hand from '@/photos/hand.jpg';

export const metadata: Metadata = { title: 'Panel agreement' };

export default async function PanelPage() {
  const member = await requireMember('/panel');
  const isCupper = member.role === 'cupper';
  const { forms } = await getAgreement();
  return (
    <main>
      <PageTop photo={hand} focus="50% 22%" title={isCupper ? 'My agreement' : 'Panel agreement'} />
      <div className="page">
        <Agreement forms={forms} />
      </div>
    </main>
  );
}
