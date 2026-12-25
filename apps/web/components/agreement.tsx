import type { Agreement as AgreementData } from '@addis/contracts';
import { describeLean, reachOf } from '@/lib/agreement';
import { plural } from '@/lib/words';

export function Agreement({ forms }: { forms: AgreementData['forms'] }) {
  if (forms.length === 0) {
    return (
      <p className="notice">
        Nothing to compare yet. This page fills up when two or more people score the same coffees
        blind and the coffees are revealed.
      </p>
    );
  }
  return (
    <>
      <p className="hint">
        Each cupper next to the average of the others on the same coffees, in the last six months.
        It shows where people differ, not who is right.
      </p>
      {forms.map(({ protocolId, name, cuppers }) => {
        const reach = reachOf(cuppers);
        return (
          <section key={protocolId} className="agreement">
            <h2>{name}</h2>
            <ul>
              {cuppers.map((cupper) => (
                <li key={cupper.id}>
                  <div>
                    <strong>{cupper.name}</strong>
                    <span>{plural(cupper.coffees, 'shared coffee')}</span>
                  </div>
                  <div className="lean" data-empty={cupper.lean === null} aria-hidden="true">
                    {cupper.lean !== null && (
                      <i style={{ left: `${((cupper.lean + reach) / (2 * reach)) * 100}%` }} />
                    )}
                  </div>
                  <div>
                    <strong>{describeLean(cupper)}</strong>
                    {cupper.distance !== null && (
                      <span>Usually {cupper.distance.toFixed(1)} points away on one coffee</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <div className="lean-scale" aria-hidden="true">
              <p>
                <span>{reach} lower</span>
                <span>same</span>
                <span>{reach} higher</span>
              </p>
            </div>
          </section>
        );
      })}
    </>
  );
}
