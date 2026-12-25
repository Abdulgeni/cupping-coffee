import type { Metadata } from 'next';
import Link from 'next/link';
import { Agreement } from '@/components/agreement';
import { PhotoHeader } from '@/components/photo-header';
import { getAgreement, requireMember } from '@/lib/api';
import hand from '@/photos/hand.jpg';

export const metadata: Metadata = { title: 'Panel agreement' };

export default async function PanelPage() {
  const member = await requireMember('/panel');
  const isCupper = member.role === 'cupper';
  const { forms } = await getAgreement();
  return (
    <main>
      <PhotoHeader
        photo={hand}
        focus="50% 22%"
        title={isCupper ? 'My agreement' : 'Panel agreement'}
      >
        <Link href="/">Sessions</Link>
      </PhotoHeader>
      <div className="page">
        <Agreement forms={forms} />
      </div>
    </main>
  );
}
