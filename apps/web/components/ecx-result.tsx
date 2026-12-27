import { CUP_POINTS, ECX_GRADES, type EcxResult, RAW_POINTS } from '@addis/contracts';
import { ecxTitle, sayMissing } from '@/lib/ecx-words';

type Props = { result: EcxResult; isWide?: boolean };

/** The grade, the points that make it, and how far the next grade is. */
export function EcxCard({ result, isWide = false }: Props) {
  const { raw, cup, total, grade } = result;
  const Title = isWide ? 'h3' : 'h2';
  return (
    <div className="ecx-card" data-wide={isWide || undefined} data-graded={grade !== null}>
      <Title>{ecxTitle(result)}</Title>
      <p>{grade === null ? sayMissing(result) : `${total} of 100 points`}</p>
      <dl>
        <div>
          <dt>Raw beans</dt>
          <dd>
            {raw}
            <small> of {RAW_POINTS}</small>
          </dd>
        </div>
        <div>
          <dt>Cup</dt>
          <dd>
            {cup}
            <small> of {CUP_POINTS}</small>
          </dd>
        </div>
      </dl>
      <Ladder {...result} />
    </div>
  );
}

/** From 0 to 100 points, with the place where each grade begins. */
function Ladder({ total, grade }: EcxResult) {
  const zones = ECX_GRADES.map((zone, index) => ({
    ...zone,
    size: (ECX_GRADES[index - 1]?.from ?? 100) - zone.from,
  })).toReversed();
  return (
    <div className="ladder" aria-hidden="true">
      <i style={{ inlineSize: `${total}%` }} />
      <ol>
        {zones.map((zone) => (
          <li key={zone.grade} style={{ flexGrow: zone.size }} data-here={zone.grade === grade}>
            {zone.grade}
          </li>
        ))}
      </ol>
    </div>
  );
}
