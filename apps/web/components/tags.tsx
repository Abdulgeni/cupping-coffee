'use client';

import type { SessionDetail } from '@addis/contracts';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { judgeSample } from '@/lib/roast-words';
import { problem, send } from '@/lib/send';
import { describeCoffee } from '@/lib/words';

type Props = { session: SessionDetail; now: number };

/** The two halves of a double-blind table. Nobody gets both. */
export function Tags({ session, now }: Props) {
  const { helper, nameTags, codeTags } = session;
  if (!helper) return null;
  return (
    <>
      {nameTags && (
        <section className="tags">
          <h2>Put a tag on each sample</h2>
          <p className="hint">
            Write the tag on the sample, and no name. Then give all of them to {helper.name}, who
            swaps the tags for codes while you are away.
          </p>
          <ul>
            {nameTags.map(({ tag, identity, roast }) => {
              const sample = roast && judgeSample(roast, now);
              return (
                <li key={tag}>
                  <strong>{tag}</strong>
                  <span>
                    {identity.name}
                    <small>{describeCoffee(identity)}</small>
                    {sample && sample.state !== 'ready' && (
                      <small className="sample-warning">
                        {sample.title}. {sample.text}
                      </small>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {codeTags && <Swap session={session} codeTags={codeTags} />}
      {!codeTags && helper.doneAt === null && (
        <p className="notice tags-wait" role="status">
          The codes are not on the bowls yet. {helper.name} puts them on.
        </p>
      )}
    </>
  );
}

function Swap({
  session: { id, helper },
  codeTags,
}: {
  session: SessionDetail;
  codeTags: NonNullable<SessionDetail['codeTags']>;
}) {
  const router = useRouter();
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  const done = async () => {
    setState({ busy: true });
    const answer = await send('POST', `/v1/sessions/${id}/swapped`);
    setState(answer.ok ? { busy: false } : { busy: false, error: problem(answer.status) });
    if (answer.ok) router.refresh();
  };
  return (
    <section className="tags">
      <h2>Swap the tags for the codes</h2>
      <p className="hint">
        Each sample has a tag. Take it off and put the code on its bowls. Do it alone, and tell
        nobody which tag got which code.
      </p>
      <ul>
        {codeTags.map(({ tag, code }) => (
          <li key={tag}>
            <strong>{tag}</strong>
            <span className="tag-code">
              <span className="sr">gets the code </span>
              {code}
            </span>
          </li>
        ))}
      </ul>
      {helper?.doneAt ? (
        <p className="notice">You said that the codes are on. The panel can score.</p>
      ) : (
        <button type="button" className="button" disabled={state.busy} onClick={done}>
          {state.busy ? 'One moment\u2026' : 'The codes are on'}
        </button>
      )}
      {state.error && (
        <p className="problem" role="alert">
          {state.error}
        </p>
      )}
    </section>
  );
}
