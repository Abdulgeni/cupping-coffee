import { gradeName, type LotSummary, progressOf } from '@addis/contracts';
import { noteColors } from '@addis/protocols';
import Link from 'next/link';
import { describeLot, noteNames, plural, seedOf, stockOf } from '@/lib/words';
import { Bowl } from './bowl';
import { StepMarks } from './step-marks';

/** One line for each lot. The boxes belong to the form around it, which compares lots. */
export function LotList({ lots }: { lots: LotSummary[] }) {
  return (
    <ul className="rows lots">
      {lots.map((lot) => {
        const notes = lot.latest?.notes.slice(0, 5).map((note) => note.id) ?? [];
        const extra = [
          stockOf(lot),
          lot.ecx && `ECX ${gradeName(lot.ecx.grade).toLowerCase()}, calculated`,
        ].filter(Boolean);
        return (
          <li key={lot.id}>
            <input type="checkbox" name="lot" value={lot.id} aria-label={`Compare ${lot.name}`} />
            <Bowl seed={seedOf(lot.id)} pixels={160} colors={noteColors(notes)} />
            <div className="row-name">
              <h2>
                <Link href={`/lots/${lot.id}`}>{lot.name}</Link>
              </h2>
              <p>{describeLot(lot)}</p>
              {extra.length > 0 && <p>{extra.join('. ')}</p>}
              {lot.green?.isWithin === false && <p className="over">Green beans over the limits</p>}
            </div>
            <StepMarks progress={progressOf(lot)} />
            <p className="row-score">
              {lot.latest ? (
                <>
                  <strong>{lot.latest.average.toFixed(2)}</strong>
                  <small>
                    {notes.length > 0 ? noteNames(notes) : plural(lot.cuppings, 'cupping')}
                  </small>
                </>
              ) : (
                <small>Not cupped yet</small>
              )}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
