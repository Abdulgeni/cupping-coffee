import type { MySheet } from '@addis/contracts';
import { findProtocol, type Protocol } from '@addis/protocols';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Answer } from '../lib/send';
import { type BackupStore, type Content, SheetSaver } from '../lib/sheet-saver';
import { emptySheet } from '../lib/sheet-state';

const empty = emptySheet(findProtocol('cva-affective') as Protocol).sheet;
const rated = (flavor: number): Content => ({
  sheet: { ...empty, ratings: { flavor } },
  notes: [],
});

/** Behaves like the real API: it counts revisions and accepts an exact repeat. */
class FakeServer {
  revision = 0;
  content: Content | null = null;
  calls = 0;
  mode: 'ok' | 'down' | 'losesAnswer' = 'ok';
  save = async (_id: string, body: Content & { revision: number }): Promise<Answer> => {
    this.calls++;
    if (this.mode === 'down') return { ok: false, status: 0 };
    const { revision, ...content } = body;
    const isRepeat =
      revision === this.revision - 1 && JSON.stringify(content) === JSON.stringify(this.content);
    if (!isRepeat) {
      if (revision !== this.revision) return { ok: false, status: 409 };
      this.revision++;
      this.content = content;
    }
    if (this.mode === 'losesAnswer') return { ok: false, status: 0 };
    return { ok: true, data: { revision: this.revision } };
  };
  mine = (): MySheet => ({
    coffeeId: 'c',
    sheet: this.content?.sheet ?? null,
    notes: this.content?.notes ?? [],
    description: this.content?.description ?? null,
    revision: this.revision,
    total: null,
    correction: null,
  });
}

function memoryStore(): BackupStore {
  const saved = new Map<string, string>();
  return {
    get: (id) => JSON.parse(saved.get(id) ?? 'null'),
    set: (id, backup) => {
      if (backup) saved.set(id, JSON.stringify(backup));
      else saved.delete(id);
    },
  };
}

let server: FakeServer;
let store: BackupStore;
const open = () => {
  const saver = new SheetSaver({
    start: [{ coffeeId: 'c', entry: server.mine(), empty }],
    save: server.save,
    store,
  });
  const close = saver.subscribe(() => {});
  return { saver, close, now: () => saver.snapshot().get('c') };
};
beforeEach(() => {
  vi.useFakeTimers();
  server = new FakeServer();
  store = memoryStore();
});
afterEach(() => vi.useRealTimers());

it('saves quick taps together', async () => {
  const { saver, now } = open();
  for (const rating of [5, 6, 7]) saver.change('c', rated(rating));
  await vi.advanceTimersByTimeAsync(600);
  expect(server.calls).toBe(1);
  expect(server.content).toEqual(rated(7));
  expect(now()?.status).toBe('saved');
  expect(store.get('c')).toBeNull();
});

it('keeps trying while the internet is away', async () => {
  const { saver, now } = open();
  server.mode = 'down';
  saver.change('c', rated(5));
  await vi.advanceTimersByTimeAsync(600);
  expect(now()?.status).toBe('waiting');
  saver.change('c', rated(8));
  await vi.advanceTimersByTimeAsync(9000);
  server.mode = 'ok';
  await vi.advanceTimersByTimeAsync(5000);
  expect(server.content).toEqual(rated(8));
  expect(now()?.status).toBe('saved');
});

it('goes on after the server saved but its answer was lost', async () => {
  const { saver, now } = open();
  server.mode = 'losesAnswer';
  saver.change('c', rated(5));
  await vi.advanceTimersByTimeAsync(600);
  saver.change('c', rated(9));
  server.mode = 'ok';
  await vi.advanceTimersByTimeAsync(5000);
  expect(server.content).toEqual(rated(9));
  expect(now()).toMatchObject({ status: 'saved', revision: 2 });
});

it.each(['down', 'losesAnswer'] as const)(
  'brings back unsaved work after the page was closed (%s)',
  async (mode) => {
    const first = open();
    server.mode = mode;
    first.saver.change('c', rated(5));
    await vi.advanceTimersByTimeAsync(600);
    first.saver.change('c', rated(8));
    first.close();
    server.mode = 'ok';
    const second = open();
    expect(second.now()?.sheet.ratings).toEqual({ flavor: 8 });
    await vi.advanceTimersByTimeAsync(600);
    expect(server.content).toEqual(rated(8));
    expect(store.get('c')).toBeNull();
  },
);

it('never writes over another device', async () => {
  const { saver, now } = open();
  server.revision = 3;
  server.content = rated(2);
  saver.change('c', rated(9));
  await vi.advanceTimersByTimeAsync(20_000);
  expect(now()?.status).toBe('stale');
  expect(server.content).toEqual(rated(2));
  expect(server.calls).toBe(1);
  expect(open().now()?.sheet.ratings).toEqual({ flavor: 2 });
});

it('knows when everything is saved before locking', async () => {
  const { saver } = open();
  saver.change('c', rated(5));
  const settled = saver.settle();
  await vi.advanceTimersByTimeAsync(0);
  expect(await settled).toBe(true);
  server.mode = 'down';
  saver.change('c', rated(6));
  expect(await saver.settle()).toBe(false);
});

it('does not change a locked sheet', async () => {
  const { saver, now } = open();
  saver.setLocked('c', 79);
  saver.change('c', rated(9));
  await vi.advanceTimersByTimeAsync(5000);
  expect(server.calls).toBe(0);
  expect(now()).toMatchObject({ total: 79, sheet: empty });
});

it('keeps how strong a coffee is through a lost connection, and sends it only when asked', async () => {
  const description = { strengths: { acidity: 12 }, tastes: ['sweet' as const], feels: [] };
  const start = () => ({
    start: [{ coffeeId: 'c', entry: server.mine(), empty }],
    save: server.save,
    store,
    describes: true,
  });
  const first = new SheetSaver(start());
  const close = first.subscribe(() => {});
  expect(first.snapshot().get('c')?.description).toEqual({ strengths: {}, tastes: [], feels: [] });
  server.mode = 'down';
  first.change('c', { ...rated(7), description });
  await vi.advanceTimersByTimeAsync(600);
  close();
  // The page is opened again, and the internet is back.
  server.mode = 'ok';
  const second = new SheetSaver(start());
  second.subscribe(() => {});
  await vi.advanceTimersByTimeAsync(600);
  expect(second.snapshot().get('c')?.status).toBe('saved');
  expect(server.content?.description).toEqual(description);

  server = new FakeServer();
  store = memoryStore();
  const { saver } = open();
  saver.change('c', rated(6));
  await vi.advanceTimersByTimeAsync(600);
  expect(server.content).not.toHaveProperty('description');
});
