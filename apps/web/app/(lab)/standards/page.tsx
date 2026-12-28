import {
  DEFECTS,
  describeRecipe,
  ECX_GRADES,
  gradeName,
  MIN_SHARED_COFFEES,
  MOST_CATEGORY_2,
  REST,
  ROAST_COLOR,
  SAMPLE_GRAMS,
  STANDARD_RECIPE,
  TABLE_KINDS,
} from '@addis/contracts';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FormList, FormListSkeleton } from '@/components/form-list';
import { PageTop } from '@/components/page-top';
import { requireMember } from '@/lib/api';
import photo from '@/photos/spoons.jpg';

export const metadata: Metadata = { title: 'Forms and standards' };

const HOUR = 3_600_000;

/** The rules that the lab works by. The numbers are the same ones that the scoring uses. */
export default async function StandardsPage() {
  await requireMember('/standards');
  return (
    <main>
      <PageTop
        photo={photo}
        title="Forms and standards"
        lead="The rules behind every score and every grade."
      />
      <div className="page standards">
        <section>
          <h2>Scoring forms</h2>
          <p className="hint">
            Open a form to practice on your own. Practice scores are not saved.
          </p>
          <Suspense fallback={<FormListSkeleton />}>
            <FormList />
          </Suspense>
          <p>
            A score is an internal score of this lab. It is not a certificate of the SCA, the CQI or
            a Q Grader. In the 2004 form, 80 points or more is what the trade calls specialty
            coffee.
          </p>
        </section>
        <section>
          <h2>The table</h2>
          <ul>
            {TABLE_KINDS.map(({ id, name, text }) => (
              <li key={id}>
                <strong>{name}.</strong> {text}
              </li>
            ))}
            <li>The codes are random, and the coffees stand behind them in a random order.</li>
            <li>
              A locked sheet can only be opened again with a reason that the whole table reads.
            </li>
            <li>The panel agreement compares people after {MIN_SHARED_COFFEES} shared coffees.</li>
          </ul>
        </section>
        <section>
          <h2>Sample and water</h2>
          <dl className="facts">
            <Fact name="Bowl" value={describeRecipe(STANDARD_RECIPE)} />
            <Fact name="Break the crust" value={`After ${STANDARD_RECIPE.breakAfter} minutes`} />
            <Fact name="Roast color" value={`${ROAST_COLOR} on the Agtron Gourmet scale`} />
            <Fact
              name="Rest after the roast"
              value={`${REST.from / HOUR} to ${REST.until / HOUR} hours`}
            />
          </dl>
          <p className="hint">From SCA 102-2024, the sample preparation standard.</p>
        </section>
        <section>
          <h2>Green beans</h2>
          <p>
            From {SAMPLE_GRAMS} g. A lot is within the limits with no full defect of category 1 and
            at most {MOST_CATEGORY_2} of category 2.
          </p>
          <div className="standard-tables">
            {([1, 2] as const).map((category) => (
              <table key={category}>
                <caption>Category {category}</caption>
                <thead>
                  <tr>
                    <th scope="col">Defect</th>
                    <th scope="col">Beans for one full defect</th>
                  </tr>
                </thead>
                <tbody>
                  {DEFECTS.filter((defect) => defect.category === category).map((defect) => (
                    <tr key={defect.id}>
                      <th scope="row">{defect.name}</th>
                      <td>{defect.perFull}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}
          </div>
          <p className="hint">From the SCA grading form for arabica.</p>
        </section>
        <section>
          <h2>ECX grade</h2>
          <p>
            The raw beans give up to 40 points and the cup gives up to 60. The grade here is
            calculated, and only the ECX gives an official one.
          </p>
          <table>
            <thead>
              <tr>
                <th scope="col">Grade</th>
                <th scope="col">Points</th>
              </tr>
            </thead>
            <tbody>
              {ECX_GRADES.map(({ grade, from }, index) => {
                const above = ECX_GRADES[index - 1];
                return (
                  <tr key={grade}>
                    <th scope="row">{gradeName(grade)}</th>
                    <td>{above ? `${from} to ${above.from - 1}` : `${from} to 100`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="hint">From the Coffee Contracts of the ECX, September 2015.</p>
        </section>
      </div>
    </main>
  );
}

function Fact({ name, value }: { name: string; value: string }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{value}</dd>
    </div>
  );
}
