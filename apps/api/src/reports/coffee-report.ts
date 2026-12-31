import { fileURLToPath } from 'node:url';
import { cupOf } from '@addis/brand';
import {
  describeRecipe,
  type Grading,
  judgeGreen,
  MAX_STRENGTH,
  restHours,
  SAMPLE_GRAMS,
  type SampleRoast,
  type SessionDetail,
  type SessionResults,
  type Strength,
  sayDescribed,
  sayDeviations,
  seedOfCode,
  type TableKind,
} from '@addis/contracts';
import { findNote } from '@addis/protocols';
import PDFDocument from 'pdfkit';
import { COLOR, drawBrand, PROCESS } from './brand.js';
import { type Doc, FONTS, fitText, LINE_HEIGHT, line } from './type.js';

type Coffee = SessionResults['coffees'][number] & { average: number };
export type ReportInput = {
  coffee: Coffee;
  /** Short facts about the lot, such as the altitude. */
  facts: string[];
  /** People whose scores count in the average. */
  cuppers: number;
  protocol: SessionDetail['protocol'];
  recipe: SessionDetail['recipe'];
  kind: TableKind;
  /** The newest look at the green beans of the lot. */
  grading?: Grading;
  /** How the sample was roasted, and when the water went in. */
  sample: SampleRoast | null;
  pouredAt: Date | null;
  revealedAt: Date;
  /** False for a copy that leaves the building while its form may not. */
  withScores: boolean;
};

const PAGE = { width: 595.28, height: 841.89, margin: 48 };
const HEADER = 292;
const PHOTO = fileURLToPath(new URL('../../assets/report-header.jpg', import.meta.url));
const BOWL = { x: 468, y: 214, radius: 148 };
const LEFT = PAGE.margin;
const RIGHT = PAGE.width - PAGE.margin;

const day = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Africa/Addis_Ababa',
});

/** One page about one coffee, for a buyer. It never names a cupper or another coffee. */
export async function coffeeReport(input: ReportInput): Promise<Buffer> {
  const { coffee, revealedAt } = input;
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
  footer(doc, reportLines(input));
  doc.end();
  return done;
}

/** The small print: how the sample was made ready and cupped. */
export function reportLines(input: ReportInput): string[] {
  const { coffee, protocol, revealedAt, withScores } = input;
  return [
    ...(input.sample ? describeSample(input.sample, input.pouredAt) : []),
    ...(input.grading ? [describeGrading(input.grading)] : []),
    `Code ${coffee.code}, cupped ${KIND_WORDS[input.kind]}. Results of ${day.format(revealedAt)}.` +
      (withScores ? ` Form: ${protocol.name}.` : ''),
    ...(input.recipe ? [`Each bowl: ${describeRecipe(input.recipe)}.`] : []),
    withScores
      ? 'An internal score by the Addis Exporter panel. It is not an SCA or Q certificate.'
      : 'By the Addis Exporter panel. This copy has no scores. It is not an SCA or Q certificate.',
  ];
}

const KIND_WORDS: Record<TableKind, string> = {
  blind: 'blind',
  double: 'double-blind',
  open: 'open, so everybody knew the names',
};

function header(doc: Doc, { coffee, facts }: ReportInput) {
  const { identity, code } = coffee;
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
  drawBrand(doc, { x: LEFT, y: 34, size: 40, color: COLOR.white });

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
  const { photo, turn } = cupOf(seedOfCode(code));
  doc.save().circle(BOWL.x, BOWL.y, BOWL.radius).clip();
  doc.rotate(turn, { origin: [BOWL.x, BOWL.y] });
  doc.image(
    fileURLToPath(new URL(`../../assets/cups/${photo}.jpg`, import.meta.url)),
    BOWL.x - BOWL.radius,
    BOWL.y - BOWL.radius,
    { width: BOWL.radius * 2 },
  );
  doc.restore();
}

function score(doc: Doc, { coffee, cuppers, kind, withScores }: ReportInput) {
  const blind = kind === 'open' ? '' : ' blind';
  const one = `${withScores ? 'Scored' : 'Tasted'}${blind} by one cupper`;
  const many = withScores
    ? `Average of ${cuppers}${blind} cuppers`
    : `Tasted${blind} by ${cuppers} cuppers`;
  const by = cuppers === 1 ? one : many;
  if (withScores) {
    const text = coffee.average.toFixed(2);
    const { size } = fitText(doc, text, 'title', { width: 230, height: 102, from: 92, to: 60 });
    line(doc, text, { x: LEFT - 3, y: 398, font: 'title', size, color: COLOR.espresso });
  } else {
    line(doc, 'In the cup', { x: LEFT, y: 392, font: 'title', size: 30, color: COLOR.espresso });
  }
  const small = { x: LEFT, font: 'text', size: 12, color: COLOR.muted } as const;
  line(doc, by, { ...small, y: 424 });
  line(doc, `${coffee.cups.clean} of ${coffee.cups.total} cups clean and even`, {
    ...small,
    y: 442,
  });

  if (coffee.described) {
    const words = sayDescribed(coffee.described);
    // It ends before the flavors on the right.
    const fits = fitText(doc, words, 'text', { width: 300, height: 15, from: 12, to: 8 });
    line(doc, words, { ...small, y: 460, size: fits.size });
  }

  const x = 366;
  coffee.notes.slice(0, 5).forEach(({ id }, index) => {
    const note = findNote(id);
    if (!note) return;
    const y = 398 + index * 21;
    doc.circle(x + 5, y - 4.5, 5).fill(note.color);
    line(doc, note.name, { x: x + 20, y, font: 'bold', size: 13, color: COLOR.espresso });
  });
}

/** Without scores, only how strong each part is. That is a description and not a mark. */
function strengths(doc: Doc, { coffee, protocol }: ReportInput) {
  const found = protocol.sections.flatMap((section) => {
    const strength = coffee.described?.strengths[section.id as Strength];
    return strength === undefined ? [] : [{ label: section.label, strength }];
  });
  if (found.length === 0) return;
  const track = { x: 150, width: RIGHT - 150 };
  line(doc, 'How strong', { x: LEFT, y: 490, font: 'title', size: 22, color: COLOR.espresso });
  found.forEach(({ label, strength }, index) => {
    const y = 520 + index * 26;
    const long = Math.max(8, (track.width * strength) / MAX_STRENGTH);
    line(doc, label, { x: LEFT, y, font: 'text', size: 12, color: COLOR.espresso });
    doc.roundedRect(track.x, y - 8, track.width, 8, 4).fill(COLOR.line);
    doc.roundedRect(track.x, y - 8, long, 8, 4).fill(COLOR.goldDark);
  });
  const y = 520 + found.length * 26;
  const legend = `From 0 to ${MAX_STRENGTH}. Strong is not better.`;
  line(doc, legend, { x: track.x, y, font: 'text', size: 9.5, color: COLOR.muted });
}

function profile(doc: Doc, input: ReportInput) {
  const { coffee, protocol } = input;
  if (!input.withScores) return strengths(doc, input);
  const scales = protocol.sections.filter((section) => section.kind === 'scale');
  const top = 520;
  const step = Math.min(26, 208 / scales.length);
  const track = { x: 150, width: RIGHT - 150 - 52 };
  const { described } = coffee;
  line(doc, 'Profile', { x: LEFT, y: 490, font: 'title', size: 22, color: COLOR.espresso });
  scales.forEach((section, index) => {
    const value = coffee.profile[section.id];
    if (value === undefined) return;
    const y = top + index * step;
    const share = (value - section.min) / (section.max - section.min);
    line(doc, section.label, { x: LEFT, y, font: 'text', size: 12, color: COLOR.espresso });
    doc.roundedRect(track.x, y - 8, track.width, 8, 4).fill(COLOR.line);
    doc.roundedRect(track.x, y - 8, Math.max(8, track.width * share), 8, 4).fill(COLOR.goldDark);
    const strength = described?.strengths[section.id as Strength];
    if (strength !== undefined) {
      const long = Math.max(3, (track.width * strength) / MAX_STRENGTH);
      doc.roundedRect(track.x, y + 3, long, 3, 1.5).fill(COLOR.espresso);
    }
    const digits = section.step < 1 ? 2 : 1;
    const at = { x: RIGHT, y, font: 'bold', size: 12, color: COLOR.espresso } as const;
    line(doc, value.toFixed(digits), { ...at, align: 'right' });
  });
  const first = scales[0];
  if (!first) return;
  const y = top + scales.length * step;
  const small = { y, font: 'text', size: 9.5, color: COLOR.muted } as const;
  if (described) {
    const legend = `The thin line is how strong it is, from 0 to ${MAX_STRENGTH}. Strong is not better.`;
    line(doc, legend, { ...small, x: track.x + 18 });
  }
  line(doc, String(first.min), { ...small, x: track.x });
  line(doc, String(first.max), { ...small, x: track.x + track.width, align: 'right' });
}

/** The SCA asks to tell everyone when a sample was not roasted or rested by its standard. */
function describeSample({ roast, roastedAt }: SampleRoast, pouredAt: Date | null): string[] {
  const roasted = Date.parse(roastedAt);
  const cupped = pouredAt?.getTime() ?? null;
  const hours = cupped === null ? 0 : restHours(roasted, cupped);
  const facts = [
    `Sample roasted on ${day.format(roasted)}`,
    ...(cupped === null ? [] : [`${hours} hour${hours === 1 ? '' : 's'} before the cupping`]),
    ...(roast.color === null ? [] : [`color ${roast.color} (Agtron Gourmet, ground)`]),
  ];
  const outside = sayDeviations(roast, roasted, cupped);
  return [`${facts.join(', ')}.`, ...(outside ? [outside] : [])];
}

function describeGrading({ green, gradedAt }: Grading) {
  const { category1, category2 } = judgeGreen(green);
  const on = day.format(new Date(gradedAt));
  return `Green beans of ${on}, full defects in ${SAMPLE_GRAMS} g: ${category1} of category 1, ${category2} of category 2.`;
}

function footer(doc: Doc, lines: string[]) {
  // Many lines stand closer together, so that they stay below the profile.
  const step = lines.length > 5 ? 12 : 14;
  const top = 824 - lines.length * step;
  doc.rect(LEFT, top - 18, RIGHT - LEFT, 0.75).fill(COLOR.line);
  lines.forEach((text, index) => {
    const y = top + index * step;
    line(doc, text, { x: LEFT, y, font: 'text', size: 9.5, color: COLOR.muted });
  });
}
