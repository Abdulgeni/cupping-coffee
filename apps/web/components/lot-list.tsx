import { gradeName, type LotSummary, verdictName } from '@addis/contracts';
import { noteColors } from '@addis/protocols';
import Link from 'next/link';
import { describeLot, noteNames, plural, seedOf, stockOf } from '@/lib/words';
import { Bowl } from './bowl';

export function LotList({ lots }: { lots: LotSummary[] }) {
  return (
    <ul className="ranking lots">
      {lots.map((lot) => {
        const notes = lot.latest?.notes.slice(0, 5).map((note) => note.id) ?? [];
        return (
          <li key={lot.id}>
            <Bowl
              seed={seedOf(lot.id)}
              pixels={200}
              colors={noteColors(notes)}
              className="ranking-bowl"
            />
            <div>
              <h3>
                <Link href={`/lots/${lot.id}`}>{lot.name}</Link>
              </h3>
              <p>{describeLot(lot)}</p>
              {lot.verdict && (
                <p className="verdict-mark" data-verdict={lot.verdict}>
                  {verdictName(lot.verdict)}
                </p>
              )}
              {notes.length > 0 && <p>{noteNames(notes)}</p>}
              {lot.green && (
                <p className="green-mark" data-over={!lot.green.isWithin}>
                  {lot.green.isWithin
                    ? 'Green beans within the limits'
                    : 'Green beans over the limits'}
                </p>
              )}
              {lot.ecx && (
                <p className="green-mark">
                  Calculated ECX {gradeName(lot.ecx.grade).toLowerCase()}, {lot.ecx.total} points
                </p>
              )}
            </div>
            <p className="stock">{stockOf(lot)}</p>
            <div className="latest">
              {lot.latest ? (
                <>
                  <strong>{lot.latest.average.toFixed(2)}</strong>
                  <p>{plural(lot.cuppings, 'cupping')}</p>
                </>
              ) : (
                <p>Not cupped yet</p>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
