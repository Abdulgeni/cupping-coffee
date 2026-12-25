import { createRequire } from 'node:module';

const { resolve } = createRequire(import.meta.url);

export const FONTS = {
  title: resolve('@fontsource/marcellus/files/marcellus-latin-400-normal.woff'),
  text: resolve('@fontsource/instrument-sans/files/instrument-sans-latin-400-normal.woff'),
  bold: resolve('@fontsource/instrument-sans/files/instrument-sans-latin-600-normal.woff'),
  ethiopic: resolve(
    '@fontsource/noto-sans-ethiopic/files/noto-sans-ethiopic-ethiopic-400-normal.woff',
  ),
};
export type Font = 'title' | 'text' | 'bold';
export type Doc = PDFKit.PDFDocument;

// The brand fonts have no Amharic letters, so those parts of a name use their own font.
const ETHIOPIC = /([\u1200-\u139f\u2d80-\u2ddf]+)/;
const pieces = (text: string, font: Font) =>
  text
    .split(ETHIOPIC)
    .filter(Boolean)
    .map((part) => ({ part, font: ETHIOPIC.test(part) ? 'ethiopic' : font }));

const widthOf = (doc: Doc, text: string, font: Font, size: number) =>
  pieces(text, font).reduce(
    (sum, piece) => sum + doc.font(piece.font).fontSize(size).widthOfString(piece.part),
    0,
  );

/** Writes one line. The y position is where the letters stand. */
export function line(
  doc: Doc,
  text: string,
  at: { x: number; y: number; font: Font; size: number; color: string; align?: 'right' },
) {
  let x = at.align === 'right' ? at.x - widthOf(doc, text, at.font, at.size) : at.x;
  for (const { part, font } of pieces(text, at.font)) {
    doc.font(font).fontSize(at.size).fillColor(at.color);
    doc.text(part, x, at.y, { lineBreak: false, baseline: 'alphabetic' });
    x += doc.widthOfString(part);
  }
}

function wrap(doc: Doc, text: string, font: Font, size: number, width: number): string[] {
  const lines = [''];
  // A word that is wider than the page is cut between its letters.
  const words = text
    .split(/\s+/)
    .flatMap((word) => (widthOf(doc, word, font, size) > width ? [...word] : [`${word} `]));
  for (const word of words) {
    const longer = `${lines.at(-1)}${word}`;
    if (lines.at(-1) && widthOf(doc, longer.trimEnd(), font, size) > width) lines.push(word);
    else lines[lines.length - 1] = longer;
  }
  return lines.map((l) => l.trimEnd());
}

export const LINE_HEIGHT = 1.1;

/** The biggest size at which the text fits, and its lines. */
export function fitText(
  doc: Doc,
  text: string,
  font: Font,
  room: { width: number; height: number; from: number; to: number },
): { size: number; lines: string[] } {
  for (let size = room.from; size > room.to; size -= 2) {
    const lines = wrap(doc, text, font, size, room.width);
    if (lines.length * size * LINE_HEIGHT <= room.height) return { size, lines };
  }
  return { size: room.to, lines: wrap(doc, text, font, room.to, room.width) };
}
