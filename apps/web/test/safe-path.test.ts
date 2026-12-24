import { expect, it } from 'vitest';
import { safePath } from '../lib/safe-path';

it('keeps a page of this site', () => {
  expect(safePath('/score/cva-affective?x=1')).toBe('/score/cva-affective?x=1');
});

it.each([
  'https://evil.example',
  '//evil.example',
  '/\\evil.example',
  '/\t/evil.example',
  'javascript:alert(1)',
  '',
  null,
])('turns %j into the start page', (path) => {
  expect(safePath(path)).toBe('/');
});
