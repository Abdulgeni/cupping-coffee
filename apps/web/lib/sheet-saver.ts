import {
  type Description,
  EMPTY_DESCRIPTION,
  type MySheet,
  SavedSheetSchema,
} from '@addis/contracts';
import type { Sheet } from '@addis/protocols';
import type { Answer } from './send';

export type Content = {
  sheet: Sheet;
  notes: string[];
  /** Only at a table where the coffees are described. */
  description?: Description;
};
export type SaveStatus =
  | 'saved'
  | 'saving'
  /** No answer from the server. It tries again by itself. */
  | 'waiting'
  | 'signedOut'
  /** Another device saved a different version. */
  | 'stale'
  /** The sheet is locked or the coffees are revealed. */
  | 'closed'
  | 'refused';
export type Entry = Content & { revision: number; total: number | null; status: SaveStatus };

/** A copy on this device, kept until the server has everything. */
type Backup = Content & { revision: number; sending: Content | null };
export type BackupStore = {
  get: (coffeeId: string) => Backup | null;
  set: (coffeeId: string, backup: Backup | null) => void;
};

type Options = {
  start: { coffeeId: string; entry: MySheet; empty: Sheet }[];
  /** Whether the coffees are described at this table. */
  describes?: boolean;
  save: (coffeeId: string, body: Content & { revision: number }) => Promise<Answer>;
  store: BackupStore;
  delay?: number;
  retryDelay?: number;
};

type Slot = {
  entry: Entry;
  /** What the server may already have. It is sent again unchanged after a lost answer. */
  sending: Content | null;
  timer?: ReturnType<typeof setTimeout>;
  busy?: Promise<void>;
};

const isSame = (a: Content, b: Content) => {
  const sorted = (values: Record<string, number>) =>
    Object.entries(values).toSorted(([x], [y]) => (x < y ? -1 : 1));
  const flat = ({ sheet, notes, description = EMPTY_DESCRIPTION }: Content) =>
    JSON.stringify([
      sheet.protocolId,
      sheet.protocolVersion,
      sorted(sheet.ratings),
      sheet.cups.map((cup) => [cup.mark, cup.failed]),
      sheet.defectType ?? null,
      notes,
      sorted(description.strengths),
      description.tastes,
      description.feels,
    ]);
  return flat(a) === flat(b);
};

const contentOf = ({ sheet, notes, description }: Content): Content => ({
  sheet,
  notes,
  ...(description ? { description } : {}),
});

const DEAD: SaveStatus[] = ['stale', 'closed', 'refused'];

/** Saves every change by itself, one request at a time for each coffee. */
export class SheetSaver {
  private readonly slots = new Map<string, Slot>();
  private readonly listeners = new Set<() => void>();
  private entries: ReadonlyMap<string, Entry> = new Map();
  private stopped = false;
  private isRestored = false;

  constructor(private readonly options: Options) {
    for (const { coffeeId, entry, empty } of options.start) {
      const { notes, revision, total } = entry;
      const sheet = entry.sheet ?? empty;
      const start: Entry = {
        sheet,
        notes,
        ...(options.describes ? { description: entry.description ?? EMPTY_DESCRIPTION } : {}),
        revision,
        total,
        status: 'saved',
      };
      this.slots.set(coffeeId, { entry: start, sending: null });
    }
    this.publish();
  }

  subscribe = (listener: () => void) => {
    this.stopped = false;
    this.listeners.add(listener);
    // Not earlier, because the page that the server drew knows nothing about this device.
    if (!this.isRestored) this.restore();
    for (const [coffeeId, slot] of this.slots)
      if (slot.entry.status === 'saving') this.plan(coffeeId, 0);
    return () => {
      this.listeners.delete(listener);
      this.stopped = this.listeners.size === 0;
      if (this.stopped) for (const slot of this.slots.values()) clearTimeout(slot.timer);
    };
  };
  snapshot = () => this.entries;

  change(coffeeId: string, content: Content) {
    const slot = this.slots.get(coffeeId);
    if (!slot || slot.entry.total !== null || DEAD.includes(slot.entry.status)) return;
    this.update(slot, { ...content, status: 'saving' });
    this.backUp(coffeeId, slot);
    this.plan(coffeeId, this.options.delay ?? 500);
  }

  setLocked(coffeeId: string, total: number) {
    const slot = this.slots.get(coffeeId);
    if (!slot) return;
    this.update(slot, { total, status: 'saved' });
    this.options.store.set(coffeeId, null);
  }

  /** Tries every waiting save now, for example when the internet comes back. */
  retry = () => {
    for (const [coffeeId, slot] of this.slots) {
      if (['saving', 'waiting', 'signedOut'].includes(slot.entry.status)) this.plan(coffeeId, 0);
    }
  };

  /** Finishes all saves. True when the server has everything. */
  async settle(): Promise<boolean> {
    await Promise.all([...this.slots.keys()].map((coffeeId) => this.flush(coffeeId)));
    return [...this.slots.values()].every((slot) => slot.entry.status === 'saved');
  }

  /** Brings back work that never reached the server. */
  private restore() {
    this.isRestored = true;
    for (const [coffeeId, slot] of this.slots) {
      const backup = this.options.store.get(coffeeId);
      if (!backup) continue;
      const { revision, total } = slot.entry;
      // Either the server never got the last save, or it did and only its answer was lost.
      const arrived =
        backup.sending !== null &&
        revision === backup.revision + 1 &&
        isSame(slot.entry, backup.sending);
      const fits = total === null && (revision === backup.revision || arrived);
      if (fits && !isSame(slot.entry, backup)) {
        this.update(slot, { ...contentOf(backup), status: 'saving' });
      } else {
        this.options.store.set(coffeeId, null);
      }
    }
  }

  private plan(coffeeId: string, delay: number) {
    const slot = this.slots.get(coffeeId);
    if (!slot || this.stopped) return;
    clearTimeout(slot.timer);
    slot.timer = setTimeout(() => this.flush(coffeeId), delay);
  }

  private flush(coffeeId: string): Promise<void> {
    const slot = this.slots.get(coffeeId);
    if (!slot) return Promise.resolve();
    clearTimeout(slot.timer);
    slot.busy ??= this.push(coffeeId, slot).finally(() => {
      slot.busy = undefined;
    });
    return slot.busy;
  }

  private async push(coffeeId: string, slot: Slot) {
    while (!['saved', ...DEAD].includes(slot.entry.status)) {
      const { revision } = slot.entry;
      slot.sending ??= contentOf(slot.entry);
      this.backUp(coffeeId, slot);
      const answer = await this.options.save(coffeeId, { ...slot.sending, revision });
      const saved = SavedSheetSchema.safeParse(answer.ok ? answer.data : null);
      if (!saved.success) {
        this.fail(coffeeId, slot, answer.ok ? 0 : answer.status);
        return;
      }
      const sent = slot.sending;
      slot.sending = null;
      const isDone = isSame(sent, slot.entry);
      this.update(slot, {
        revision: saved.data.revision,
        status: isDone ? 'saved' : 'saving',
      });
      if (isDone) this.options.store.set(coffeeId, null);
    }
  }

  private fail(coffeeId: string, slot: Slot, code: number) {
    const known: Record<number, SaveStatus> = {
      400: 'refused',
      401: 'signedOut',
      404: 'closed',
      409: 'stale',
      422: 'refused',
      423: 'closed',
    };
    const status = known[code] ?? 'waiting';
    this.update(slot, { status });
    if (!DEAD.includes(status)) this.plan(coffeeId, this.options.retryDelay ?? 4000);
  }

  private backUp(coffeeId: string, { entry, sending }: Slot) {
    const { revision } = entry;
    this.options.store.set(coffeeId, { ...contentOf(entry), revision, sending });
  }

  private update(slot: Slot, change: Partial<Entry>) {
    slot.entry = { ...slot.entry, ...change };
    this.publish();
  }

  private publish() {
    this.entries = new Map([...this.slots].map(([id, slot]) => [id, slot.entry]));
    for (const listener of this.listeners) listener();
  }
}

/** Keeps backups in the browser. Private windows may refuse, and then nothing is kept. */
export function browserStore(memberId: string): BackupStore {
  const key = (coffeeId: string) => `addis:sheet:${memberId}:${coffeeId}`;
  return {
    get: (coffeeId) => {
      try {
        return JSON.parse(localStorage.getItem(key(coffeeId)) ?? 'null') as Backup | null;
      } catch {
        return null;
      }
    },
    set: (coffeeId, backup) => {
      try {
        if (backup) localStorage.setItem(key(coffeeId), JSON.stringify(backup));
        else localStorage.removeItem(key(coffeeId));
      } catch {
        // The server copy still works.
      }
    },
  };
}
