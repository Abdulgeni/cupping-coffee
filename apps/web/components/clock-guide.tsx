'use client';

import type { SessionDetail } from '@addis/contracts';
import Link from 'next/link';
import { guide } from '@/lib/clock-words';
import { useTableClock } from '@/lib/use-table-clock';

type Props = { session: SessionDetail; coffeeId: string; renderedAt: number };

/** One line on the sheet that says what to do with this coffee now. */
export function ClockGuide({ session, coffeeId, renderedAt }: Props) {
  const clock = useTableClock(session, renderedAt);
  if (!clock) return null;
  const isDue = clock.coffees.some((coffee) => coffee.stage === 'breaking');
  return (
    <Link href={`/sessions/${session.id}/clock`} className="clock-guide" data-due={isDue}>
      {guide(clock, coffeeId)}
      <span className="sr">. Open the table clock</span>
    </Link>
  );
}
