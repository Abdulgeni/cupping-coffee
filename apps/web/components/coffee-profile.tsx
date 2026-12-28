import {
  restHours,
  type SampleRoast,
  type SessionDetail,
  type SessionResults,
  sayDeviations,
  seedOfCode,
} from '@addis/contracts';
import { findNote, noteColors, type Protocol } from '@addis/protocols';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { roastFacts } from '@/lib/roast-words';
import { dateOf, plural } from '@/lib/words';
import { Bowl } from './bowl';
import { Dots } from './dots';
import { TasteShape } from './taste-shape';

type Props = {
  isOpen: boolean;
  coffee: SessionResults['coffees'][number];
  cuppers: SessionResults['cuppers'];
  protocol: Protocol;
  onTable: SessionDetail['coffees'][number] | undefined;
  /** Null for people who do not see the lots, or when it is not from a lot. */
  lotId: string | null;
  /** Where the PDF is. */
  report: string;
  /** The link for a buyer, for judges and admins. */
  share?: ReactNode;
};

export function CoffeeProfile({
  isOpen,
  coffee,
  cuppers,
  protocol,
  onTable,
  lotId,
  report,
  share,
}: Props) {
  const isBlind = (id: string) => cuppers.some((cupper) => cupper.id === id && cupper.isBlind);
  const nameOf = (id: string) => cuppers.find((cupper) => cupper.id === id)?.name ?? '';
  const counted = coffee.scores.filter((score) => isBlind(score.cupperId)).length;
  const who = isOpen ? 'cupper' : 'blind cupper';
  const hasOpen = counted < coffee.scores.length;
  const notes = coffee.notes.slice(0, 5);
  const scales = protocol.sections.filter((section) => section.kind === 'scale');

  return (
    <div className="page coffee">
      <section className="coffee-score">
        <Bowl
          seed={seedOfCode(coffee.code)}
          pixels={560}
          colors={noteColors(notes.map((note) => note.id))}
        />
        <strong>{coffee.average?.toFixed(2) ?? '\u2013'}</strong>
        <p>{counted === 0 ? 'Nobody scored this coffee' : plural(counted, who)}</p>
        {notes.length > 0 && (
          <ul className="note-list">
            {notes.map(({ id, count }) => (
              <li key={id}>
                <i style={{ background: findNote(id)?.color }} />
                {findNote(id)?.name}
                {count > 1 && <small>{count} cuppers</small>}
              </li>
            ))}
          </ul>
        )}
        {counted > 0 && (
          <>
            <a href={report} className="button" download>
              Download the PDF report
            </a>
            <p className="wait">It takes a few seconds to draw.</p>
          </>
        )}
        {lotId && (
          <Link href={`/lots/${lotId}`} className="to-lot">
            See the whole history of this lot
          </Link>
        )}
        {counted > 0 && share}
      </section>
      <section>
        <h2>Profile</h2>
        <p className="hint">
          The number is the average of the {who}s. Each dot is one cupper.
          {hasOpen && ' An open dot knew the name and is not counted.'}
        </p>
        <ul className="profile">
          {scales.map((section) => (
            <li key={section.id}>
              <span>{section.label}</span>
              <Dots
                low={section.min}
                high={section.max}
                dots={coffee.scores.flatMap(({ cupperId, ratings }) => {
                  const value = ratings[section.id];
                  return value === undefined
                    ? []
                    : [{ id: cupperId, value, isOpen: !isBlind(cupperId) }];
                })}
              />
              <strong>
                {coffee.profile[section.id]?.toFixed(section.step < 1 ? 2 : 1) ?? '\u2013'}
              </strong>
            </li>
          ))}
        </ul>
        <div className="table-scroll">
          <table>
            <caption>Every cupper</caption>
            <thead>
              <tr>
                <th scope="col">Cupper</th>
                {scales.map((section) => (
                  <th key={section.id} scope="col">
                    {section.label}
                  </th>
                ))}
                <th scope="col">Score</th>
              </tr>
            </thead>
            <tbody>
              {coffee.scores.map(({ cupperId, ratings, total }) => (
                <tr key={cupperId}>
                  <th scope="row">
                    {nameOf(cupperId)}
                    {!isBlind(cupperId) && <small>Not counted</small>}
                  </th>
                  {scales.map((section) => (
                    <td key={section.id}>{ratings[section.id] ?? '\u2013'}</td>
                  ))}
                  <td>{total.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {coffee.cups.total > 0 && (
          <p className="hint">
            {coffee.cups.clean} of {coffee.cups.total} cups were clean and even.
          </p>
        )}
        {coffee.described && (
          <TasteShape
            described={coffee.described}
            cuppers={coffee.scores.map(({ cupperId, strengths }) => ({
              cupperId,
              strengths,
              isOpen: !isBlind(cupperId),
            }))}
          />
        )}
        {onTable?.roast && <Sample roast={onTable.roast} pouredAt={onTable.pouredAt} />}
      </section>
    </div>
  );
}

type SampleProps = { roast: SampleRoast; pouredAt: string | null };

/** How the sample was roasted. Anything outside the standard is said openly. */
function Sample({ roast: { roast, roastedAt }, pouredAt }: SampleProps) {
  const roasted = Date.parse(roastedAt);
  const cupped = pouredAt === null ? null : Date.parse(pouredAt);
  const outside = sayDeviations(roast, roasted, cupped);
  const facts = [
    ['Roasted on', dateOf(roastedAt)],
    ['Rest', cupped === null ? '' : plural(restHours(roasted, cupped), 'hour')],
    ['Color', roast.color === null ? '' : `${roast.color} Agtron Gourmet, ground`],
    ...roastFacts(roast),
  ].filter(([, value]) => value);
  return (
    <div className="sample">
      <h2>The sample</h2>
      {outside && <p className="sample-warning">{outside}</p>}
      <dl className="facts">
        {facts.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
