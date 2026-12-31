/** How many photos of a cup of coffee, seen from above, there are. */
export const CUPS = 11;

/**
 * Every coffee keeps its own cup: one of the photos, turned by some degrees, so that two
 * coffees with the same photo still look different. The phone app has the same rule in
 * `lib/core/cups.dart`, and `test/cups.json` checks both.
 */
export const cupOf = (seed: number) => ({
  photo: (seed % CUPS) + 1,
  turn: (Math.floor(seed / CUPS) * 47) % 360,
});
