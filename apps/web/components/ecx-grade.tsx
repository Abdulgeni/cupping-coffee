import {
  ECX_PARTS,
  type EcxGrading,
  type Grade,
  gradeName,
  judgeEcx,
  type LotDetail,
  mostOf,
  partsOf,
  pointsOf,
} from '@addis/contracts';
import Link from 'next/link';
import { ecxNotes, ecxProblems, ecxTitle, sayPart } from '@/lib/ecx-words';
import { dateOf, plural } from '@/lib/words';
import { EcxCard } from './ecx-result';

/** The grade that the ECX would give to a lot, calculated from its own table. */
export function EcxGrade({ lot: { id, ecx, grade } }: { lot: LotDetail }) {
  const [newest, ...older] = ecx;
  return (
    <section className="green">
      <div className="page-head">
        <h2>ECX grade</h2>
        {newest && (
          <Link href={`/lots/${id}/ecx`} className="to-panel">
            Grade again
          </Link>
        )}
      </div>
      {newest ? (
        <Newest lotId={id} grading={newest} declared={grade} />
      ) : (
        <>
          <p className="hint">
            See which export grade this lot would get. The raw beans give 40 points and the cup
            gives 60.
          </p>
          <Link href={`/lots/${id}/ecx`} className="button outline">
            Work out the ECX grade
          </Link>
        </>
      )}
      {older.length > 0 && (
        <details>
          <summary>{plural(older.length, 'older sheet')}</summary>
          <ul>
            {older.map((grading) => {
              const result = judgeEcx(grading.sheet);
              return (
                <li key={grading.id}>
                  {whoAndWhen(grading)} {ecxTitle(result)}: raw {result.raw}, cup {result.cup}.
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </section>
  );
}

const whoAndWhen = ({ gradedAt, gradedBy }: EcxGrading) =>
  `${dateOf(gradedAt)}${gradedBy ? `, by ${gradedBy}` : ''}.`;

type NewestProps = { lotId: string; grading: EcxGrading; declared: Grade | null };

function Newest({ lotId, grading, declared }: NewestProps) {
  const { sheet } = grading;
  const result = judgeEcx(sheet);
  const { raw, cup } = partsOf(sheet.kind);
  const isComplete = result.grade !== null;
  const toSheet = `/lots/${lotId}/ecx?from`;
  return (
    <>
      <EcxCard result={result} isWide />
      {!isComplete && (
        <Link href={toSheet} className="button">
          Complete the sheet
        </Link>
      )}
      {ecxProblems(sheet, result).map((problem) => (
        <p key={problem} className="ecx-over">
          {problem}
        </p>
      ))}
      {ecxNotes(sheet, result).map((note) => (
        <p key={note}>{note}</p>
      ))}
      {isComplete && declared !== null && declared !== result.grade && (
        <p>The details of this lot say {gradeName(declared)}.</p>
      )}
      <ul className="ecx-parts">
        {[...raw, ...cup].map((part) => {
          const points = pointsOf(sheet, part);
          const most = mostOf(sheet.kind, part);
          return (
            points !== null && (
              <li key={part}>
                <span>{ECX_PARTS[part]}</span>
                <span>{sayPart(sheet, part)}</span>
                <div aria-hidden="true">
                  <i style={{ inlineSize: `${(points / most) * 100}%` }} />
                </div>
                <b>
                  {points}
                  <small> of {most}</small>
                </b>
              </li>
            )
          );
        })}
      </ul>
      <p className="hint">
        {whoAndWhen(grading)} {isComplete && <Link href={toSheet}>Correct it</Link>}
      </p>
      <p className="hint">
        Calculated here, from the ECX table of September 2015. It is not an official grade.
      </p>
    </>
  );
}
