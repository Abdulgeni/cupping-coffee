import { isColorOff, ROAST_COLOR } from '@addis/contracts';

/** From light to dark on the Agtron scale. */
const LIGHT = 95;
const DARK = 25;
const placeOf = (color: number) =>
  `${(Math.min(1, Math.max(0, (LIGHT - color) / (LIGHT - DARK))) * 100).toFixed(1)}%`;

/** Where the color of a roast is, beside the one that the SCA asks for. */
export function RoastColor({ color }: { color: number }) {
  return (
    <div className="roast-color">
      <p>
        Color <strong>{color}</strong>
      </p>
      <div aria-hidden="true">
        <i data-target style={{ insetInlineStart: placeOf(ROAST_COLOR) }}>
          {ROAST_COLOR}
        </i>
        <i style={{ insetInlineStart: placeOf(color) }} />
      </div>
      {isColorOff(color) && (
        <p data-off>This is outside the SCA standard. The report will say so.</p>
      )}
      <small>Agtron Gourmet, ground. The mark is the {ROAST_COLOR} of the SCA.</small>
    </div>
  );
}
