import Link from 'next/link';
import { HomePage } from '@/components/home-page';
import { Icon } from '@/components/icon';
import { PageTop } from '@/components/page-top';
import { Split } from '@/components/split';
import { currentMember, getHome } from '@/lib/api';
import { dayOf, greetingAt } from '@/lib/words';
import swirl from '@/photos/swirl.jpg';
import table from '@/photos/table.jpg';

export default async function Home() {
  const member = await currentMember();
  if (!member) return <Welcome />;
  const now = new Date();
  return (
    <main>
      <PageTop
        photo={table}
        focus="50% 68%"
        title={`${greetingAt(now)}, ${member.name}`}
        lead={dayOf(now.toISOString())}
        isTall
      >
        {member.role !== 'cupper' && (
          <Link href="/sessions/new" className="button">
            <Icon name="plus" size={20} />
            New session
          </Link>
        )}
      </PageTop>
      <HomePage home={await getHome()} role={member.role} />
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
