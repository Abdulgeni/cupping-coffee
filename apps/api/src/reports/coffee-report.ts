import { fileURLToPath } from 'node:url';
import { bowlPixels } from '@addis/brand';
import type { SessionDetail, SessionResults } from '@addis/contracts';
import { findNote, noteColors } from '@addis/protocols';
import PDFDocument from 'pdfkit';
import { toPng } from './png.js';
import { type Doc, FONTS, fitText, LINE_HEIGHT, line } from './type.js';

type Coffee = SessionResults['coffees'][number] & { average: number };
export type ReportInput = {
  coffee: Coffee;
  /** Short facts about the lot, such as the altitude. */
  facts: string[];
  /** People whose scores count in the average. */
  cuppers: number;
  protocol: SessionDetail['protocol'];
  revealedAt: Date;
};

const COLOR = {
  espresso: '#1b100a',
  gold: '#d9a257',
  goldDark: '#b9772f',
  line: '#e6d6bf',
  muted: '#6b5443',
  onDark: '#e9d9c3',
  white: '#ffffff',
};
const PAGE = { width: 595.28, height: 841.89, margin: 48 };
const HEADER = 292;
const PHOTO = fileURLToPath(new URL('../../assets/report-header.jpg', import.meta.url));
const BOWL = { x: 468, y: 214, radius: 148, pixels: 600 };
const LEFT = PAGE.margin;
const RIGHT = PAGE.width - PAGE.margin;

const PROCESS = {
  washed: 'Washed',
  natural: 'Natural',
  honey: 'Honey',
  anaerobic: 'Anaerobic',
  other: 'Other process',
};
const day = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Africa/Addis_Ababa',
});

/** One page about one coffee, for a buyer. It never names a cupper or another coffee. */
export async function coffeeReport(input: ReportInput): Promise<Buffer> {
  const { coffee, protocol, revealedAt } = input;
  const doc = new PDFDocument({
    size: 'A4',
    margin: 0,
    lang: 'en',
    info: {
      Title: `${coffee.identity.name}, cupping report`,
      Author: 'Addis Exporter',
      CreationDate: revealedAt,
    },
  });
  for (const [name, file] of Object.entries(FONTS)) doc.registerFont(name, file);
  const parts: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (part: Buffer) => parts.push(part));
    doc.on('end', () => resolve(Buffer.concat(parts)));
    doc.on('error', reject);
  });

  header(doc, input);
  score(doc, input);
  profile(doc, input);
  footer(doc, `Code ${coffee.code}, cupped blind. Results of ${day.format(revealedAt)}.`, protocol);
  doc.end();
  return done;
}

function header(doc: Doc, { coffee, facts }: ReportInput) {
  const { identity, code, notes } = coffee;
  const y = HEADER;
  const { width } = PAGE;
  doc.save().rect(0, 0, width, y).clip();
  doc.image(PHOTO, 0, 0, { cover: [width, y], align: 'center', valign: 'center' });
  // Dark enough on the left for white letters, whatever the photo shows there.
  const veil = doc.linearGradient(0, 0, width, 0);
  veil.stop(0, COLOR.espresso, 0.9).stop(0.5, COLOR.espresso, 0.72).stop(1, COLOR.espresso, 0.3);
  doc.rect(0, 0, width, y).fill(veil);
  doc.restore();
  // The same gold curve as on the website.
  doc.path(`M0 ${y}C200 ${y + 14} 320 ${y - 42} ${width} ${y - 54}V${y + 20}H0Z`).fill(COLOR.white);
  doc
    .path(
      `M0 ${y - 4}C200 ${y + 10} 317 ${y - 50} ${width} ${y - 60}V${y - 53}C323 ${y - 40} 201 ${y + 16} 0 ${y + 1}Z`,
    )
    .fill(COLOR.gold);
  brand(doc);

  const about = fitText(doc, facts.join(', '), 'text', { width: 250, height: 42, from: 11, to: 7 });
  const name = fitText(doc, identity.name, 'title', {
    width: 250,
    height: facts.length > 0 ? 84 : 122,
    from: 50,
    to: 12,
  });
  const place = fitText(
    doc,
    [PROCESS[identity.process], identity.origin].filter(Boolean).join(', '),
    'text',
    { width: 250, height: 30, from: 13, to: 8 },
  );
  // Written from the bottom up, so that a long name grows towards the logo.
  let baseline = 240;
  if (facts.length > 0) {
    for (const text of about.lines.toReversed()) {
      line(doc, text, {
        x: LEFT,
        y: baseline,
        font: 'text',
        size: about.size,
        color: COLOR.onDark,
      });
      baseline -= about.size * 1.3;
    }
    baseline -= 3;
  }
  for (const text of place.lines.toReversed()) {
    line(doc, text, { x: LEFT, y: baseline, font: 'text', size: place.size, color: COLOR.onDark });
    baseline -= place.size * 1.25;
  }
  baseline -= 12;
  for (const text of name.lines.toReversed()) {
    line(doc, text, { x: LEFT, y: baseline, font: 'title', size: name.size, color: COLOR.white });
    baseline -= name.size * LINE_HEIGHT;
  }

  const shade = doc.radialGradient(BOWL.x, BOWL.y + 14, 0, BOWL.x, BOWL.y + 14, BOWL.radius + 24);
  shade.stop(0.8, '#000000', 0.4).stop(1, '#000000', 0);
  doc.circle(BOWL.x, BOWL.y + 14, BOWL.radius + 24).fill(shade);
  const colors = noteColors(notes.slice(0, 5).map((note) => note.id));
  const pixels = bowlPixels({ colors, seed: Number(code), pixels: BOWL.pixels });
  doc.image(toPng(pixels, BOWL.pixels), BOWL.x - BOWL.radius, BOWL.y - BOWL.radius, {
    width: BOWL.radius * 2,
  });
}

function brand(doc: Doc) {
  const size = 40;
  doc
    .save()
    .translate(LEFT, 34)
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
  const at = { x: LEFT + size + 10, y: 62, font: 'title', size: 17, color: COLOR.white } as const;
  line(doc, 'Addis Exporter', at);
}

function score(doc: Doc, { coffee, cuppers }: ReportInput) {
  const text = coffee.average.toFixed(2);
  const { size } = fitText(doc, text, 'title', { width: 230, height: 102, from: 92, to: 60 });
  line(doc, text, { x: LEFT - 3, y: 398, font: 'title', size, color: COLOR.espresso });
  const by = cuppers === 1 ? 'Scored blind by one cupper' : `Average of ${cuppers} blind cuppers`;
  const small = { x: LEFT, font: 'text', size: 12, color: COLOR.muted } as const;
  line(doc, by, { ...small, y: 424 });
  line(doc, `${coffee.cups.clean} of ${coffee.cups.total} cups clean and even`, {
    ...small,
    y: 442,
  });

  const x = 366;
  coffee.notes.slice(0, 5).forEach(({ id }, index) => {
    const note = findNote(id);
    if (!note) return;
    const y = 398 + index * 21;
    doc.circle(x + 5, y - 4.5, 5).fill(note.color);
    line(doc, note.name, { x: x + 20, y, font: 'bold', size: 13, color: COLOR.espresso });
  });
}

function profile(doc: Doc, { coffee, protocol }: ReportInput) {
  const scales = protocol.sections.filter((section) => section.kind === 'scale');
  const top = 520;
  const step = Math.min(26, 208 / scales.length);
  const track = { x: 150, width: RIGHT - 150 - 52 };
  line(doc, 'Profile', { x: LEFT, y: 490, font: 'title', size: 22, color: COLOR.espresso });
  scales.forEach((section, index) => {
    const value = coffee.profile[section.id];
    if (value === undefined) return;
    const y = top + index * step;
    const share = (value - section.min) / (section.max - section.min);
    line(doc, section.label, { x: LEFT, y, font: 'text', size: 12, color: COLOR.espresso });
    doc.roundedRect(track.x, y - 8, track.width, 8, 4).fill(COLOR.line);
    doc.roundedRect(track.x, y - 8, Math.max(8, track.width * share), 8, 4).fill(COLOR.goldDark);
    const digits = section.step < 1 ? 2 : 1;
    const at = { x: RIGHT, y, font: 'bold', size: 12, color: COLOR.espresso } as const;
    line(doc, value.toFixed(digits), { ...at, align: 'right' });
  });
  const first = scales[0];
  if (!first) return;
  const y = top + scales.length * step;
  const small = { y, font: 'text', size: 9.5, color: COLOR.muted } as const;
  line(doc, String(first.min), { ...small, x: track.x });
  line(doc, String(first.max), { ...small, x: track.x + track.width, align: 'right' });
}

function footer(doc: Doc, about: string, protocol: ReportInput['protocol']) {
  doc.rect(LEFT, 768, RIGHT - LEFT, 0.75).fill(COLOR.line);
  const small = { x: LEFT, font: 'text', size: 9.5, color: COLOR.muted } as const;
  line(doc, `${about} Form: ${protocol.name}.`, { ...small, y: 787 });
  const note = 'An internal score by the Addis Exporter panel. It is not an SCA or Q certificate.';
  line(doc, note, { ...small, y: 802 });
}
