/**
 * The clock of the table is the clock of the server, because phones and laptops can be
 * minutes apart. Every answer of the server carries its time in whole seconds.
 */
let offset = 0;

/** Small differences are noise from the network, and following them would make a clock jump. */
const NOISE = 2000;

export function learnTime(date: string | null, askedAt: number, answeredAt: number) {
  const time = Date.parse(date ?? '');
  // A slow answer does not say well when the server wrote it.
  if (Number.isNaN(time) || answeredAt - askedAt > 5000) return;
  const found = time + 500 - (askedAt + answeredAt) / 2;
  if (Math.abs(found - offset) > NOISE) offset = found;
}

export const serverNow = () => Date.now() + offset;
/** From the time of this device to the time of the server. */
export const toServerTime = (time: number) => time + offset;
