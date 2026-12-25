import { expect, it } from 'vitest';
import { bowlPixels } from '../src/index.js';
import example from './bowl-example.json' with { type: 'json' };

const options = { colors: [], seed: 390, pixels: 24 };

it('draws the same bowl for the same code, with empty corners', () => {
  const image = bowlPixels(options);
  expect(image).toHaveLength(24 * 24 * 4);
  expect(image).toEqual(bowlPixels(options));
  expect(image[3]).toBe(0);
  expect(image[(12 * 24 + 12) * 4 + 3]).toBe(255);
});

it('changes with the code and with the flavors', () => {
  expect(bowlPixels({ ...options, seed: 391 })).not.toEqual(bowlPixels(options));
  expect(bowlPixels({ ...options, colors: ['#b79df0'] })).not.toEqual(bowlPixels(options));
});

it('draws the example that the phone app is tested with', () => {
  expect([...bowlPixels(example)]).toEqual(example.image);
});
