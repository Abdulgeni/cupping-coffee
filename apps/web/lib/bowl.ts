/** Draws a cupping bowl of coffee seen from above. Flavor colors tint its crema. */

type Rgb = readonly [number, number, number];
export type BowlOptions = { colors: readonly string[]; seed: number; pixels: number };

const COFFEE: readonly Rgb[] = [
  [24, 11, 6],
  [58, 28, 14],
  [126, 70, 32],
  [196, 133, 72],
  [238, 200, 146],
];
/** Where the coffee ends and the porcelain begins, as a share of the radius. */
const RIM = 0.845;

const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const blend = (a: Rgb, b: Rgb, t: number): Rgb => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];
const pick = (list: readonly Rgb[], index: number): Rgb =>
  list[clamp(Math.floor(index), 0, list.length - 1)] ?? [0, 0, 0];
const parse = (hex: string): Rgb => [
  Number.parseInt(hex.slice(1, 3), 16),
  Number.parseInt(hex.slice(3, 5), 16),
  Number.parseInt(hex.slice(5, 7), 16),
];

function randomFrom(seed: number) {
  let state = (seed * 2654435 + 49297) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth random hills, plus a version with finer detail on top. */
function noiseFrom(random: () => number) {
  const lattice = Float32Array.from({ length: 4096 }, random);
  const at = (x: number, y: number) => lattice[(x & 63) + (y & 63) * 64] ?? 0;
  const noise = (x: number, y: number) => {
    const col = Math.floor(x);
    const row = Math.floor(y);
    const u = x - col;
    const v = y - row;
    const p = u * u * (3 - 2 * u);
    const q = v * v * (3 - 2 * v);
    return mix(
      mix(at(col, row), at(col + 1, row), p),
      mix(at(col, row + 1), at(col + 1, row + 1), p),
      q,
    );
  };
  const detailed = (x: number, y: number) =>
    noise(x, y) * 0.57 +
    noise(x * 2.1 + 7, y * 2.1 + 3) * 0.29 +
    noise(x * 4.3 + 1, y * 4.3 + 9) * 0.14;
  return { noise, detailed };
}

function porcelain(radius: number, light: number) {
  const across = Math.max(0, (radius - RIM) / (1 - RIM));
  const lip = Math.sin(across * Math.PI);
  const wall = clamp((0.5 - across) / 0.2);
  return 224 + 28 * lip + light * (18 - 54 * wall) * (1 - lip * 0.45);
}

export function drawBowl(canvas: HTMLCanvasElement, { colors, seed, pixels }: BowlOptions) {
  const context = canvas.getContext('2d');
  if (!context) return;
  canvas.width = pixels;
  canvas.height = pixels;

  const random = randomFrom(seed);
  const { noise, detailed } = noiseFrom(random);
  const palette = colors.map(parse);
  const centerX = (random() - 0.5) * 0.3;
  const centerY = (random() - 0.5) * 0.3;
  const twist = 2.6 + random() * 1.4;
  const image = context.createImageData(pixels, pixels);
  const softEdge = 2 / pixels;

  const coffee = (x: number, y: number, radius: number, light: number): Rgb => {
    const dx = x - centerX;
    const dy = y - centerY;
    const angle = twist * (1.1 - Math.hypot(dx, dy)) ** 2 * 1.6;
    const u = dx * Math.cos(angle) - dy * Math.sin(angle) + 5;
    const v = dx * Math.sin(angle) + dy * Math.cos(angle) + 5;
    const warpX = detailed(u * 1.5, v * 1.5);
    const warpY = detailed(u * 1.5 + 11, v * 1.5 + 4);
    const height =
      detailed(u * 1.7 + warpX * 2.4, v * 1.7 + warpY * 2.4) + 0.02 * noise(u * 34, v * 34);

    const edge = Math.max(0, (radius - 0.66) / 0.18);
    const crema = Math.min(
      1,
      (0.5 + 0.5 * Math.sin(height * 21)) ** 1.5 * 0.86 + edge * edge * 0.45,
    );
    const tone = crema * 3.999;
    let color = blend(pick(COFFEE, tone), pick(COFFEE, tone + 1), tone % 1);

    if (palette.length > 0) {
      const spread = detailed(u * 1.2 + warpY * 1.5 + 20, v * 1.2 + 31);
      const place = clamp((spread - 0.27) / 0.46, 0, 0.999) * palette.length;
      const tint = blend(
        pick(palette, place),
        pick(palette, place + 1),
        clamp((place % 1) / 0.3 - 7 / 3),
      );
      const level = 0.34 + 0.85 * crema;
      const glow = 40 * Math.max(0, crema - 0.7);
      const lit: Rgb = [tint[0] * level + glow, tint[1] * level + glow, tint[2] * level + glow];
      color = blend(color, lit, Math.min(1, crema * 1.5) * 0.64);
    }

    const bubbles = noise(x * 46 + 9, y * 46 + 2) * 0.6 + noise(x * 90, y * 90) * 0.4;
    const foam = Math.max(0, bubbles - 0.62) * (0.25 + crema) * (0.6 + edge) * 90;
    const hx = x + 0.3;
    const hy = y + 0.5;
    const shine = Math.exp(-(hx * hx * 7 + hy * hy * 60 + hx * hy * 24)) * 95;
    const shade = 1 - Math.max(0, (radius - 0.66) / 0.185) * Math.max(0, light) * 0.62;
    return [
      (color[0] + foam + shine) * shade,
      (color[1] + foam * 0.86 + shine) * shade,
      (color[2] + foam * 0.66 + shine) * shade,
    ];
  };

  for (let row = 0; row < pixels; row++) {
    for (let col = 0; col < pixels; col++) {
      const x = ((col + 0.5) / pixels) * 2 - 1;
      const y = ((row + 0.5) / pixels) * 2 - 1;
      const radius = Math.hypot(x, y);
      if (radius > 1) continue;
      const light = (-(x + y) * Math.SQRT1_2) / Math.max(radius, 0.01);
      const cover = clamp((radius - RIM) / (softEdge * 1.6) + 0.5);
      let color: Rgb = cover < 1 ? coffee(x, y, radius, light) : [0, 0, 0];
      if (cover > 0) {
        const white = porcelain(radius, light);
        color = blend(color, [white, white - 2, white - 7], cover);
      }
      image.data.set(
        [...color, 255 * Math.min(1, (1 - radius) / softEdge)],
        (row * pixels + col) * 4,
      );
    }
  }
  context.putImageData(image, 0, 0);
}
