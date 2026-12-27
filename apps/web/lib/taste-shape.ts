import { type Described, MAX_STRENGTH, STRENGTHS } from '@addis/contracts';

/** Where a corner of the shape is, on a circle with its middle at 0, 0. */
export function cornerOf(index: number, strength: number, radius: number) {
  const angle = (index / STRENGTHS.length) * 2 * Math.PI - Math.PI / 2;
  const far = (strength / MAX_STRENGTH) * radius;
  // Rounded, so the server and the browser draw exactly the same.
  const round = (value: number) => Math.round(value * 100) / 100;
  return { x: round(Math.cos(angle) * far), y: round(Math.sin(angle) * far) };
}

export const shapeOf = (strengths: Described['strengths'], radius: number) =>
  STRENGTHS.map(({ id }, index) => {
    const { x, y } = cornerOf(index, strengths[id] ?? 0, radius);
    return `${x},${y}`;
  }).join(' ');
