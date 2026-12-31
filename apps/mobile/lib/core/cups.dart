/// How many photos of a cup of coffee, seen from above, there are.
const cups = 11;

/// Every coffee keeps its own cup: one of the photos, turned by some degrees. The website has
/// the same rule in `packages/brand/src/cups.ts`.
({int photo, int turn}) cupOf(int seed) => (photo: seed % cups + 1, turn: seed ~/ cups * 47 % 360);
