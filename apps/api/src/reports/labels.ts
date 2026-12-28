import { gradeName, harvestName, type LotFields, type SessionDetail } from '@addis/contracts';
import PDFDocument from 'pdfkit';
import { encode } from 'uqr';
import { COLOR, drawBrand, PROCESS } from './brand.js';
import { type Doc, FONTS, type Font, fitText, LINE_HEIGHT, line } from './type.js';

const PAGE = { width: 595.28, height: 841.89, margin: 17 };
const COLUMNS = 2;
/** Room between the cut line and the words. */
const PAD = 14;

type Box = { x: number; y: number; width: number; height: number };
type Draw = (doc: Doc, box: Box) => void;

/** Fills A4 pages with boxes of one size, and thin lines to cut along. */
async function printSheet(title: string, rows: number, boxes: Draw[]): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margin: 0, info: { Title: title } });
  for (const [name, file] of Object.entries(FONTS)) doc.registerFont(name, file);
  const parts: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (part: Buffer) => parts.push(part));
    doc.on('end', () => resolve(Buffer.concat(parts)));
    doc.on('error', reject);
  });
  const width = (PAGE.width - 2 * PAGE.margin) / COLUMNS;
  const height = (PAGE.height - 2 * PAGE.margin) / rows;
  boxes.forEach((draw, index) => {
    const place = index % (COLUMNS * rows);
    if (index > 0 && place === 0) doc.addPage();
    const x = PAGE.margin + (place % COLUMNS) * width;
    const y = PAGE.margin + Math.floor(place / COLUMNS) * height;
    doc.rect(x, y, width, height).dash(3, { space: 3 }).lineWidth(0.5).stroke(COLOR.line);
    doc.undash();
    draw(doc, { x, y, width, height });
  });
  doc.end();
  return done;
}

/** Black on white, because a code in brand colors is harder to scan. */
function drawCode(doc: Doc, link: string, at: { x: number; y: number; size: number }) {
  const { data, size } = encode(link, { ecc: 'M', border: 0 });
  const step = at.size / size;
  data.forEach((row, r) => {
    row.forEach((isDark, c) => {
      if (isDark) doc.rect(at.x + c * step, at.y + r * step, step, step);
    });
  });
  // One shape, so that no printer leaves white hairs between the squares.
  doc.fill('#000000');
}

/** Writes text into a box from the top, as big as fits. The place under it comes back. */
function write(
  doc: Doc,
  text: string,
  at: { x: number; y: number; font: Font; color: string },
  room: { width: number; height: number; from: number; to: number },
): number {
  if (!text) return at.y;
  const { size, lines } = fitText(doc, text, at.font, room);
  let { y } = at;
  for (const words of lines) {
    line(doc, words, { ...at, y: y + size * 0.82, size });
    y += size * LINE_HEIGHT;
  }
  return y;
}

/** Labels for sample bags. A phone camera opens the lot from the code. */
export function lotLabels(
  lot: Pick<
    LotFields,
    'name' | 'process' | 'region' | 'place' | 'station' | 'harvest' | 'grade' | 'reference'
  >,
  link: string,
  count: number,
): Promise<Buffer> {
  const about = [
    PROCESS[lot.process],
    lot.region || lot.place,
    lot.harvest === null ? '' : harvestName(lot.harvest),
    lot.grade === null ? '' : gradeName(lot.grade),
  ];
  const draw: Draw = (doc, { x, y, width, height }) => {
    const code = 98;
    const left = x + PAD;
    const right = x + width - PAD - code;
    const room = right - left - 12;
    const bottom = y + height - PAD;
    drawBrand(doc, { x: left, y: y + PAD - 2, size: 20, color: COLOR.espresso });
    const dark = { x: left, color: COLOR.espresso } as const;
    const quiet = { x: left, font: 'text', color: COLOR.muted } as const;
    let next = write(
      doc,
      lot.name,
      { ...dark, y: y + 42, font: 'title' },
      { width: room, height: 44, from: 20, to: 8 },
    );
    const small = { width: room, height: 22, from: 9, to: 6 };
    next = write(doc, about.filter(Boolean).join(', '), { ...quiet, y: next + 4 }, small);
    next = write(doc, lot.station, { ...quiet, y: next + 1 }, small);
    write(doc, lot.reference, { ...dark, y: next + 3, font: 'bold' }, { ...small, height: 12 });
    // Written by hand, because every bag is filled on another day.
    line(doc, 'Sampled', { ...quiet, y: bottom, size: 8 });
    doc.rect(left + 36, bottom + 1, room - 36, 0.5).fill(COLOR.muted);
    drawCode(doc, link, { x: right, y: y + PAD, size: code });
    line(doc, 'Scan to open this lot', { ...quiet, x: right, y: bottom, size: 8 });
  };
  return printSheet(`${lot.name}, labels`, 5, Array(count).fill(draw));
}

/**
 * Cards that stand beside the bowls. Everybody at the table sees them, so they hold only
 * the code: no name, and nothing about the lot.
 */
export function tableCards(
  session: Pick<SessionDetail, 'name'> & { coffees: { id: string; code: string }[] },
  linkOf: (coffeeId: string) => string,
): Promise<Buffer> {
  return printSheet(
    `${session.name}, table cards`,
    4,
    session.coffees.map(
      ({ id, code }): Draw =>
        (doc, { x, y, width, height }) => {
          const size = 92;
          const left = x + PAD;
          const right = x + width - PAD - size;
          const quiet = { font: 'text', color: COLOR.muted } as const;
          drawBrand(doc, { x: left, y: y + PAD - 2, size: 20, color: COLOR.espresso });
          // Three wide letters need more room than three digits.
          const room = { width: right - left - 8, height: 92, from: 82, to: 40 };
          line(doc, code, {
            x: left - 3,
            y: y + 128,
            font: 'title',
            size: fitText(doc, code, 'title', room).size,
            color: COLOR.espresso,
          });
          write(
            doc,
            session.name,
            { ...quiet, x: left, y: y + height - PAD - 24 },
            { width: width - 2 * PAD, height: 24, from: 10, to: 6 },
          );
          drawCode(doc, linkOf(id), { x: right, y: y + 36, size });
          line(doc, 'Scan to score', { ...quiet, x: right, y: y + 36 + size + 13, size: 8 });
        },
    ),
  );
}
