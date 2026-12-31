import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { CUPS, cupOf } from '../src/index.js';
import examples from './cups.json' with { type: 'json' };

it.each(examples)('gives coffee $seed its own cup', ({ seed, photo, turn }) => {
  expect(cupOf(seed)).toEqual({ photo, turn });
});

it('has every photo on the website, in the reports and in the phone app', () => {
  const missing = Array.from({ length: CUPS }, (_, i) => i + 1)
    .flatMap((n) => [
      `web/public/cups/${n}.webp`,
      `web/public/cups/${n}-small.webp`,
      `api/assets/cups/${n}.jpg`,
      `mobile/assets/cups/${n}.webp`,
    ])
    .filter((file) => !existsSync(new URL(`../../../apps/${file}`, import.meta.url)));
  expect(missing).toEqual([]);
});
