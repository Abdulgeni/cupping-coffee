import Link from 'next/link';
import { Suspense } from 'react';
import { FormList, FormListSkeleton } from '@/components/form-list';
import { PhotoHeader } from '@/components/photo-header';
import { SessionList, SessionListSkeleton } from '@/components/session-list';
import { Split } from '@/components/split';
import { currentMember } from '@/lib/api';
import swirl from '@/photos/swirl.jpg';
import table from '@/photos/table.jpg';

type Props = { searchParams: Promise<{ before?: string | string[] }> };

export default async function Home({ searchParams }: Props) {
  const member = await currentMember();
  if (!member) return <Welcome />;
  const { before } = await searchParams;
  const cursor = typeof before === 'string' ? before : undefined;
  const mayStart = member.role !== 'cupper';
  return (
    <main>
      <PhotoHeader photo={table} title={`Welcome, ${member.name}`}>
        {mayStart && <Link href="/lots">Lots</Link>}
        {member.role === 'admin' && <Link href="/team">Team</Link>}
      </PhotoHeader>
      <section className="page">
        <div className="page-head">
          <h2>Cupping sessions</h2>
          <Link href="/panel" className="to-panel">
            {mayStart ? 'Panel agreement' : 'My agreement'}
          </Link>
          {mayStart && (
            <Link href="/sessions/new" className="button">
              New session
            </Link>
          )}
        </div>
        <Suspense key={cursor} fallback={<SessionListSkeleton />}>
          <SessionList cursor={cursor} mayStart={mayStart} />
        </Suspense>
        <div className="page-head">
          <h2>Practice</h2>
        </div>
        <p className="hint">Try a form on your own. Practice scores are not saved.</p>
        <Suspense fallback={<FormListSkeleton />}>
          <FormList />
        </Suspense>
      </section>
    </main>
  );
}

function Welcome() {
  return (
    <Split
      photo={swirl}
      alt="Coffee and crema rising in a ribbon from a white cup"
      theme="dark"
      focus="50% 40%"
    >
      <h1>Cup blind. Score together.</h1>
      <p className="lead">The cupping lab of Addis Exporter.</p>
      <Link href="/sign-in" className="button">
        Sign in
      </Link>
    </Split>
  );
}
