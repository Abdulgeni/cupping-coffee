import {
  altitudeName,
  type Comparison as ComparisonOfLots,
  gradeName,
  harvestName,
  verdictName,
} from '@addis/contracts';
import { noteColors, type Protocol } from '@addis/protocols';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { noteNames, PROCESSES, plural, seedOf, stockOf } from '@/lib/words';
import { Bowl } from './bowl';

type Lot = ComparisonOfLots['lots'][number];
const NONE = '\u2013';

/** Up to four lots, with one line for each thing that a buyer asks about. */
export function Comparison({ lots, protocols }: { lots: Lot[]; protocols: Protocol[] }) {
  const forms = new Set(lots.flatMap((lot) => lot.cup?.form.id ?? []));
  const [formId] = forms;
  // Two forms have two scales, so their parts cannot stand next to each other.
  const form = forms.size === 1 ? protocols.find(({ id }) => id === formId) : undefined;
  const sections = form?.sections.filter((section) => section.kind === 'scale') ?? [];
  const best = Math.max(...lots.map((lot) => lot.latest?.average ?? 0));

  return (
    <>
      {forms.size > 1 && (
        <p className="hint">
          These lots were cupped with different forms, so only their final scores are here.
        </p>
      )}
      <div className="compare-scroll">
        <table className="compare">
          <thead>
            <tr>
              <th scope="col">
                <span className="sr">What</span>
              </th>
              {lots.map((lot) => (
                <th key={lot.id} scope="col">
                  <Bowl
                    seed={seedOf(lot.id)}
                    pixels={240}
                    colors={noteColors(lot.latest?.notes.slice(0, 5).map(({ id }) => id) ?? [])}
                  />
                  <Link href={`/lots/${lot.id}`}>{lot.name}</Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <Row name="Blind score" lots={lots}>
              {(lot) =>
                lot.latest && (
                  <strong className="compare-score" data-best={lot.latest.average === best}>
                    {lot.latest.average.toFixed(2)}
                    {lot.latest.average === best && <span className="sr"> (the highest)</span>}
                  </strong>
                )
              }
            </Row>
            <Row name="Scored by" lots={lots}>
              {({ cup }) => cup && `${plural(cup.cuppers, 'blind cupper')}, ${cup.form.name}`}
            </Row>
          </tbody>
          {sections.length > 0 && (
            <tbody>
              {sections.map(({ id, label, min, max }) => (
                <Row key={id} name={label} lots={lots}>
                  {({ cup }) => {
                    const value = cup?.profile[id];
                    if (value === undefined) return null;
                    return (
                      <span className="compare-part">
                        {value.toFixed(1)}
                        <span className="bar">
                          <i style={{ width: `${((value - min) / (max - min)) * 100}%` }} />
                        </span>
                      </span>
                    );
                  }}
                </Row>
              ))}
            </tbody>
          )}
          <tbody>
            <Row name="Flavors" lots={lots}>
              {({ latest }) => latest && noteNames(latest.notes.slice(0, 5).map(({ id }) => id))}
            </Row>
            <Row name="Green beans" lots={lots}>
              {({ green }) =>
                green && (
                  <span className={green.isWithin ? undefined : 'over'}>
                    {green.isWithin ? 'Within the limits' : 'Over the limits'}
                    <small>
                      {green.category1} of category 1, {green.category2} of category 2
                    </small>
                  </span>
                )
              }
            </Row>
            <Row name="Moisture" lots={lots}>
              {({ moisture }) => moisture !== null && `${moisture}%`}
            </Row>
            <Row name="ECX grade, calculated" lots={lots}>
              {({ ecx }) => ecx && `${gradeName(ecx.grade)}, ${ecx.total} points`}
            </Row>
            <Row name="Decision" lots={lots}>
              {({ verdict }) =>
                verdict && (
                  <span className="verdict-mark" data-verdict={verdict}>
                    {verdictName(verdict)}
                  </span>
                )
              }
            </Row>
          </tbody>
          <tbody>
            <Row name="Process" lots={lots}>
              {({ process }) => PROCESSES[process]}
            </Row>
            <Row name="Region" lots={lots}>
              {({ region, place }) => [region, place].filter(Boolean).join(', ')}
            </Row>
            <Row name="Altitude" lots={lots}>
              {({ altitudeFrom, altitudeTo }) =>
                altitudeFrom !== null && altitudeName(altitudeFrom, altitudeTo)
              }
            </Row>
            <Row name="Variety" lots={lots}>
              {({ variety }) => variety}
            </Row>
            <Row name="Harvest" lots={lots}>
              {({ harvest }) => harvest !== null && harvestName(harvest)}
            </Row>
            <Row name="In the store" lots={lots}>
              {(lot) => stockOf(lot)}
            </Row>
          </tbody>
        </table>
      </div>
    </>
  );
}

function Row({
  name,
  lots,
  children,
}: {
  name: string;
  lots: Lot[];
  children: (lot: Lot) => ReactNode;
}) {
  return (
    <tr>
      <th scope="row">{name}</th>
      {lots.map((lot) => (
        <td key={lot.id}>{children(lot) || NONE}</td>
      ))}
    </tr>
  );
}
