import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { CoffeeProfile } from '@/components/coffee-profile';
import { PhotoHeader } from '@/components/photo-header';
import { getResults, getSession, requireMember } from '@/lib/api';
import { describeCoffee } from '@/lib/words';
import spoons from '@/photos/spoons.jpg';

export const metadata: Metadata = { title: 'Coffee' };

type Props = { params: Promise<{ id: string; coffeeId: string }> };

export default async function CoffeePage({ params }: Props) {
  const { id, coffeeId } = await params;
  const home = `/sessions/${encodeURIComponent(id)}`;
  const member = await requireMember(`${home}/coffees/${encodeURIComponent(coffeeId)}`);
  const session = await getSession(id);
  if (!session) notFound();
  if (session.status !== 'revealed') redirect(home);
  const { coffees, cuppers } = await getResults(id);
  const coffee = coffees.find((c) => c.id === coffeeId);
  if (!coffee) notFound();
  return (
    <main>
      <PhotoHeader
        photo={spoons}
        focus="50% 60%"
        title={coffee.identity.name}
        lead={describeCoffee(coffee.identity)}
      >
        <Link href={home}>Results</Link>
      </PhotoHeader>
      <CoffeeProfile
        coffee={coffee}
        cuppers={cuppers}
        protocol={session.protocol}
        onTable={session.coffees.find((c) => c.id === coffeeId)}
        lotId={member.role === 'cupper' ? null : coffee.identity.lotId}
        report={`/api/v1${home}/coffees/${encodeURIComponent(coffeeId)}/report`}
      />
    </main>
  );
}
