'use client';

import type { SessionDetail, Stage } from '@addis/contracts';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { sayStage, sayStep } from '@/lib/clock-words';
import { chime, useAwake } from '@/lib/table-tools';
import { type ClockCoffee, useTableClock } from '@/lib/use-table-clock';
import spoons from '@/photos/spoons.jpg';
import { Brand } from './brand';

/**
 * The big clock that stands beside the bowls. It shows codes and never a name, also to the
 * person who set the table, because the cuppers look at this screen.
 */
export function TableClock({
  session,
  renderedAt,
}: {
  session: SessionDetail;
  renderedAt: number;
}) {
  const router = useRouter();
  const clock = useTableClock(session, renderedAt);
  const [hasSound, setSound] = useState(true);
  const before = useRef<string>(undefined);
  useAwake();

  // Rings for the crust of every coffee, and once when the tasting starts.
  const due = [
    ...(clock?.coffees.filter(({ stage }) => stage === 'breaking').map(({ id }) => id) ?? []),
    ...(clock?.coffees.some(({ stage }) => stage === 'tasting') ? ['taste'] : []),
  ].join();
  useEffect(() => {
    const known = before.current;
    before.current = due;
    if (known === undefined || !hasSound) return;
    if (due.split(',').some((one) => one && !known.includes(one))) chime();
  }, [due, hasSound]);

  const isRevealed = clock?.isRevealed;
  useEffect(() => {
    if (isRevealed) router.replace(`/sessions/${session.id}`);
  }, [isRevealed, router, session.id]);

  if (!clock) return null;
  const { big, small } = sayStep(clock);
  const next = clock.coffees.find((coffee) => coffee.stage === 'dry')?.id;
  return (
    <main className="clock">
      <Image src={spoons} alt="" fill priority sizes="100vw" quality={85} />
      <nav>
        <Brand />
        <button type="button" className="link" onClick={() => setSound(!hasSound)}>
          {hasSound ? 'Mute' : 'Unmute'}
        </button>
        <Link href={`/sessions/${session.id}`}>Leave the clock</Link>
      </nav>
      <header data-what={clock.step.what}>
        <h1>{big}</h1>
        <p>{small}</p>
      </header>
      <svg width="0" height="0" aria-hidden="true">
        <radialGradient id="depth" cx="0.42" cy="0.36" r="0.68">
          <stop offset="0" stopColor="#fff" stopOpacity="0.2" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.5" />
        </radialGradient>
      </svg>
      <ul data-few={clock.coffees.length <= 4}>
        {clock.coffees.map((coffee) => (
          <li key={coffee.id} data-stage={coffee.stage}>
            <Bowl coffee={coffee} breakAfter={clock.recipe.breakAfter} />
            {coffee.stage === 'dry' ? (
              <button
                type="button"
                className={coffee.id === next ? 'button' : 'button outline'}
                onClick={() => clock.pour(coffee.id)}
              >
                Water is in<span className="sr"> for {coffee.code}</span>
              </button>
            ) : (
              <p>{sayStage(coffee)}</p>
            )}
            {coffee.stage === 'steeping' && (
              <button type="button" className="link" onClick={() => clock.undo(coffee.id)}>
                Wrong tap<span className="sr"> on {coffee.code}</span>
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className="clock-note" role="status">
        {clock.problem ??
          (clock.isWaiting
            ? 'No connection. The clock runs here, and reaches the others later.'
            : '')}
      </p>
    </main>
  );
}

const ROUND = 2 * Math.PI * 94;

/** A bowl from above. The gold line runs around it until the next thing to do. */
function Bowl({ coffee, breakAfter }: { coffee: ClockCoffee; breakAfter: number }) {
  const { stage, left, code } = coffee;
  const waits: Partial<Record<Stage, number>> = {
    steeping: breakAfter * 60_000,
    cooling: (8 - breakAfter - 1) * 60_000,
  };
  const wait = waits[stage];
  const share = wait ? 1 - left / wait : stage === 'dry' ? 0 : 1;
  return (
    <svg viewBox="0 0 200 200" role="img" aria-label={code}>
      <circle className="rim" cx="100" cy="100" r="94" />
      <circle
        className="run"
        cx="100"
        cy="100"
        r="94"
        strokeDasharray={ROUND}
        strokeDashoffset={ROUND * (1 - share)}
        transform="rotate(-90 100 100)"
      />
      <circle className="coffee" cx="100" cy="100" r="82" />
      <circle cx="100" cy="100" r="82" fill="url(#depth)" />
      <text x="100" y="101" textAnchor="middle" dominantBaseline="central">
        {code}
      </text>
    </svg>
  );
}
