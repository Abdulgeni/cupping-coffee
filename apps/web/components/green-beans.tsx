import {
  DEFECTS,
  evenScreen,
  type Grading,
  judgeGreen,
  type LotDetail,
  SAMPLE_GRAMS,
  sieve,
} from '@addis/contracts';
import Image from 'next/image';
import Link from 'next/link';
import {
  colorName,
  sayMoisture,
  sayReason,
  saySize,
  screenName,
  verdictTitle,
} from '@/lib/green-words';
import { dateOf, plural } from '@/lib/words';

/** What the graders found in the green beans of a lot. */
export function GreenBeans({ lot: { id, gradings } }: { lot: LotDetail }) {
  const [newest, ...older] = gradings;
  return (
    <section className="green">
      <div className="page-head">
        <h2>Green beans</h2>
        {newest && (
          <Link href={`/lots/${id}/grade`} className="to-panel">
            Grade again
          </Link>
        )}
      </div>
      {newest ? (
        <Newest lotId={id} grading={newest} />
      ) : (
        <>
          <p className="hint">
            Count the defects in {SAMPLE_GRAMS} g before you roast a sample. It takes about ten
            minutes.
          </p>
          <Link href={`/lots/${id}/grade`} className="button outline">
            Grade the green beans
          </Link>
        </>
      )}
      {older.length > 0 && (
        <details>
          <summary>{plural(older.length, 'older grading')}</summary>
          <ul>
            {older.map((grading) => {
              const verdict = judgeGreen(grading.green);
              return (
                <li key={grading.id}>
                  {whoAndWhen(grading)} {verdictTitle(verdict)}: {verdict.category1} of category 1,{' '}
                  {verdict.category2} of category 2.
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </section>
  );
}

const whoAndWhen = ({ gradedAt, gradedBy }: Grading) =>
  `${dateOf(gradedAt)}${gradedBy ? `, by ${gradedBy}` : ''}.`;

function Newest({ lotId, grading }: { lotId: string; grading: Grading }) {
  const { green } = grading;
  const verdict = judgeGreen(green);
  const found = DEFECTS.filter((defect) => green.defects[defect.id] !== undefined);
  const rows = sieve(green.screens).filter((row) => row.grams > 0);
  const facts = [
    ['Moisture', green.moisture === null ? '' : `${green.moisture}%`],
    ['Water activity', green.waterActivity?.toFixed(2) ?? ''],
    ['Color', colorName(green.color)],
    [
      'Smell',
      { true: 'Only green coffee', false: 'Something else', null: '' }[`${green.isOdorClean}`],
    ],
    ['Size', rows.length > 0 ? saySize(evenScreen(green.screens)) : ''],
  ].filter(([, value]) => value);
  const notes = [
    ...verdict.reasons.map((reason) => sayReason(reason, verdict, green)),
    sayMoisture(green.moisture),
    green.remarks,
  ].filter(Boolean);
  return (
    <>
      <div className="green-result" data-wide>
        <h3>{verdictTitle(verdict)}</h3>
        <dl>
          <div data-over={verdict.category1 > 0}>
            <dt>Category 1</dt>
            <dd>{verdict.category1}</dd>
          </div>
          <div data-over={verdict.reasons.includes('category2')}>
            <dt>Category 2</dt>
            <dd>{verdict.category2}</dd>
          </div>
        </dl>
        <p>Full defects in {SAMPLE_GRAMS} g</p>
      </div>
      {notes.map((note) => (
        <p key={note}>{note}</p>
      ))}
      {found.length > 0 && (
        <ul className="found">
          {found.map((defect) => (
            <li key={defect.id}>
              <Image src={`/defects/${defect.id}.svg`} alt="" width={44} height={44} unoptimized />
              <strong>{green.defects[defect.id]}</strong> {defect.name}
            </li>
          ))}
        </ul>
      )}
      {facts.length > 0 && (
        <dl className="facts">
          {facts.map(([name, value]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {rows.length > 0 && (
        <ul className="sieve">
          {rows.map(({ screen, share }) => (
            <li key={screen}>
              <span>{screenName(screen)}</span>
              <i style={{ inlineSize: `${share * 100}%` }} />
              <b>{Math.round(share * 100)}%</b>
            </li>
          ))}
        </ul>
      )}
      <p className="hint">
        {whoAndWhen(grading)} <Link href={`/lots/${lotId}/grade?correct`}>Correct it</Link>
      </p>
    </>
  );
}
