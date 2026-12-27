import type { LotDetail, SampleRoast } from '@addis/contracts';
import Link from 'next/link';
import { judgeSample, roastFacts, sayRoasted } from '@/lib/roast-words';
import { plural } from '@/lib/words';
import { RoastColor } from './roast-color';

/** How the samples of a lot were roasted, and whether the newest can go on a table. */
export function SampleRoasts({ lot: { id, roasts } }: { lot: LotDetail }) {
  const [newest, ...older] = roasts;
  const now = Date.now();
  return (
    <section className="roasts">
      <div className="page-head">
        <h2>Sample roasts</h2>
        {newest && (
          <Link href={`/lots/${id}/roast`} className="to-panel">
            Roast again
          </Link>
        )}
      </div>
      {newest ? (
        <Newest lotId={id} sample={newest} now={now} />
      ) : (
        <>
          <p className="hint">
            Roast a sample the day before the table. It has to rest 8 to 24 hours.
          </p>
          <Link href={`/lots/${id}/roast`} className="button outline">
            Roast a sample
          </Link>
        </>
      )}
      {older.length > 0 && (
        <details>
          <summary>{plural(older.length, 'older roast')}</summary>
          <ul>
            {older.map((sample) => (
              <li key={sample.id}>
                {sayRoasted(sample, now)}
                {sample.roast.color !== null && `, color ${sample.roast.color}`}.
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function Newest({ lotId, sample, now }: { lotId: string; sample: SampleRoast; now: number }) {
  const { state, title, text } = judgeSample(sample, now);
  const { roast, roastedBy } = sample;
  return (
    <>
      <div className="sample-state" data-state={state}>
        <h3>{title}</h3>
        <p>{text}</p>
      </div>
      {roast.color === null ? (
        <p>
          <Link href={`/lots/${lotId}/roast?id=${sample.id}`}>Add the color</Link>
          {roast.roastedGrams === null
            ? ' and the weight after the roast.'
            : ' when it is measured.'}
        </p>
      ) : (
        <RoastColor color={roast.color} />
      )}
      <dl className="facts">
        {roastFacts(roast).map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {roast.remarks && <p>{roast.remarks}</p>}
      <p className="hint">
        {sayRoasted(sample, now)}
        {roastedBy && `, by ${roastedBy}`}.{' '}
        <Link href={`/lots/${lotId}/roast?id=${sample.id}`}>Change it</Link>
      </p>
    </>
  );
}
