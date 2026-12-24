import Image from 'next/image';
import Link from 'next/link';
import { Suspense } from 'react';
import { Brand } from '@/components/brand';
import { FormList, FormListSkeleton } from '@/components/form-list';
import { SignOut } from '@/components/sign-out';
import { CurveWide, Split } from '@/components/split';
import { currentMember } from '@/lib/api';
import swirl from '@/photos/swirl.jpg';
import table from '@/photos/table.jpg';

export default async function Home() {
  const member = await currentMember();
  if (!member) return <Welcome />;
  return (
    <main>
      <header className="photo-top">
        <Image src={table} alt="" fill priority sizes="100vw" quality={85} placeholder="blur" />
        <div className="photo-top-words">
          <nav>
            <Brand />
            {member.role === 'admin' && <Link href="/team">Team</Link>}
            <SignOut />
          </nav>
          <h1>Welcome, {member.name}</h1>
        </div>
        <CurveWide />
      </header>
      <section className="page">
        <h2>Choose a form</h2>
        <p className="hint">Score a practice coffee. Nothing is saved yet.</p>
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
