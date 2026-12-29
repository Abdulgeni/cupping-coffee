import { describe, expect, it } from 'vitest';
import { partOf } from '../lib/lot-parts';
import { isOpen, menuFor } from '../lib/menu';
import { linkTo, many, one } from '../lib/search';
import { greetingAt, roleName } from '../lib/words';

const names = (role: Parameters<typeof menuFor>[0]) => {
  const { main, rest } = menuFor(role);
  return [...main, ...rest].map(({ name }) => name);
};

describe('the menu', () => {
  it('shows only what this person may open', () => {
    expect(names('cupper')).toEqual([
      'Home',
      'Sessions',
      'My agreement',
      'Forms and standards',
      'Your account',
    ]);
    expect(names('judge')).toContain('Lots');
    expect(names('judge')).not.toContain('Team');
    expect(names('admin')).toContain('Team');
  });

  it('marks the place that is open, and never the start page for all of them', () => {
    expect(isOpen('/', '/')).toBe(true);
    expect(isOpen('/', '/lots')).toBe(false);
    expect(isOpen('/lots', '/lots/abc/grade')).toBe(true);
    expect(isOpen('/lots', '/lotsofcoffee')).toBe(false);
  });
});

describe('the words in the address', () => {
  it('leaves out what is empty', () => {
    expect(linkTo('/lots', { find: '', step: '' })).toBe('/lots');
    expect(linkTo('/lots', { find: 'a&b', step: 'cup' })).toBe('/lots?find=a%26b&step=cup');
  });

  it('reads one word, or many', () => {
    expect([one('a'), one(['a', 'b']), one(undefined)]).toEqual(['a', '', '']);
    expect([many('a'), many(['a', 'b']), many(undefined)]).toEqual([['a'], ['a', 'b'], []]);
  });

  it('opens the overview for a part that does not exist', () => {
    expect([partOf('roast'), partOf('nothing'), partOf('')]).toEqual([
      'roast',
      'overview',
      'overview',
    ]);
  });
});

it('greets by the clock in Addis Ababa', () => {
  const at = (hour: number) => greetingAt(new Date(Date.UTC(2026, 11, 28, hour)));
  // Three hours later there: 5, 11, 12, 17, 18 and 2 at night.
  expect([2, 8, 9, 14, 15, 23].map(at)).toEqual([
    'Good morning',
    'Good morning',
    'Good afternoon',
    'Good afternoon',
    'Good evening',
    'Good evening',
  ]);
});

it('says a role in one word', () => {
  expect((['cupper', 'judge', 'admin'] as const).map(roleName)).toEqual([
    'Cupper',
    'Judge',
    'Admin',
  ]);
});
