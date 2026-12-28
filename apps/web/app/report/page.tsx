import type { Metadata } from 'next';
import { Brand } from '@/components/brand';
import { SharedReportPage } from '@/components/shared-report';
import '../lab.css';

export const metadata: Metadata = { title: 'Coffee report', referrer: 'no-referrer' };

/** Open to anybody who has a link. It shows nothing without one. */
export default function ReportPage() {
  return (
    <main className="shared">
      <div className="shared-brand">
        <Brand dark isPlain />
      </div>
      <SharedReportPage />
    </main>
  );
}
