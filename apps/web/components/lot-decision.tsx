import {
  type Decision,
  FACTS,
  type LotDetail,
  newerThan,
  sayFacts,
  verdictName,
  weigh,
} from '@addis/contracts';
import Link from 'next/link';
import { dateOf, plural } from '@/lib/words';

type Props = {
  lot: LotDetail;
  mayDecide: boolean;
  /** Only the decision that counts, without the older ones. */
  isShort?: boolean;
};

/** What the lab decided about a lot, and why. */
export function LotDecision({ lot, mayDecide, isShort = false }: Props) {
  const [newest, ...rest] = lot.decisions;
  const older = isShort ? [] : rest;
  const page = `/lots/${lot.id}/decide`;
  return (
    <section className="decision">
      <div className="page-head">
        <h2>Decision</h2>
        {newest && mayDecide && (
          <Link href={page} className="to-panel">
            Decide again
          </Link>
        )}
      </div>
      {newest ? (
        <Newest decision={newest} newer={newerThan(newest.basis, weigh(lot).basis)} />
      ) : (
        <>
          <p className="hint">
            {mayDecide
              ? 'Nobody decided about this lot yet.'
              : 'Nobody decided about this lot yet. An admin does that.'}
          </p>
          {mayDecide && (
            <Link href={page} className="button outline">
              Decide about this lot
            </Link>
          )}
        </>
      )}
      {older.length > 0 && (
        <details>
          <summary>{plural(older.length, 'older decision')}</summary>
          <ul>
            {older.map((decision) => (
              <li key={decision.id}>
                {whoAndWhen(decision)} {verdictName(decision.verdict)}: {decision.reason}{' '}
                {sayFacts(decision.facts)}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

const whoAndWhen = ({ decidedAt, decidedBy }: Decision) =>
  `${dateOf(decidedAt)}${decidedBy ? `, by ${decidedBy}` : ''}.`;

type NewestProps = { decision: Decision; newer: ReturnType<typeof newerThan> };

function Newest({ decision, newer }: NewestProps) {
  return (
    <div className="decision-card">
      <strong className="stamp" data-verdict={decision.verdict}>
        {verdictName(decision.verdict)}
      </strong>
      <div>
        <blockquote>{decision.reason}</blockquote>
        <p className="quiet">{whoAndWhen(decision)}</p>
        <p className="quiet">{sayFacts(decision.facts)}</p>
      </div>
      {newer.length > 0 && (
        <p className="newer">
          New since this decision: {newer.map((fact) => FACTS[fact]).join(', ')}.
        </p>
      )}
    </div>
  );
}
