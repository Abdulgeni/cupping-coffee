import type { Process } from '@addis/contracts';
import { type Doc, line } from './type.js';

export const COLOR = {
  espresso: '#1b100a',
  gold: '#d9a257',
  goldDark: '#b9772f',
  line: '#e6d6bf',
  muted: '#6b5443',
  onDark: '#e9d9c3',
  white: '#ffffff',
};

export const PROCESS: Record<Process, string> = {
  washed: 'Washed',
  natural: 'Natural',
  honey: 'Honey',
  anaerobic: 'Anaerobic',
  other: 'Other process',
};

/** The logo with the name beside it. */
export function drawBrand(
  doc: Doc,
  { x, y, size, color }: { x: number; y: number; size: number; color: string },
) {
  doc
    .save()
    .translate(x, y)
    .scale(size / 100);
  const gold = doc.linearGradient(0, 0, 100, 100);
  gold.stop(0, '#f8e2b4').stop(0.5, '#dda95e').stop(1, '#a8692a');
  doc
    .path('M52 2C50 24 40 46 17 62C31 60 51 42 52 2Z')
    .path('M52 2C48 30 58 52 85 62C64 60 41 38 52 2Z')
    .path('M33 47C42 40 53 52 65 45C57 57 45 46 33 47Z')
    .fill(gold);
  doc
    .path(
      'M6 67H94C92 84 78 95 63 97H37C22 95 8 84 6 67ZM13 71C16 82 25 90 37 93C27 87 21 79 19 71Z',
    )
    .fill(gold, 'even-odd');
  doc.restore();
  line(doc, 'Addis Exporter', {
    x: x + size * 1.25,
    y: y + size * 0.7,
    font: 'title',
    size: size * 0.425,
    color,
  });
}
