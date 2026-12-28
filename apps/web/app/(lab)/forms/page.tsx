import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { OwnForms } from '@/components/own-forms';
import { PageTop } from '@/components/page-top';
import { listOwnForms, requireMember } from '@/lib/api';
import table from '@/photos/table.jpg';

export const metadata: Metadata = { title: 'Your own forms' };

export default async function FormsPage() {
  const member = await requireMember('/forms');
  if (member.role !== 'admin') redirect('/');
  const forms = await listOwnForms();
  return (
    <main>
      <PageTop photo={table} title="Your own forms" back={{ href: '/more', name: 'More' }} />
      <div className="page">
        <OwnForms forms={forms} />
      </div>
    </main>
  );
}
