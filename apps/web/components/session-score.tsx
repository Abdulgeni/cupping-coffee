'use client';

import {
  type Description,
  LockedSheetSchema,
  missingStrengths,
  type SessionDetail,
  seedOfCode,
} from '@addis/contracts';
import { noteColors, type Score, scoreSheet } from '@addis/protocols';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { problem, send } from '@/lib/send';
import {
  browserStore,
  type Content,
  type Entry,
  type SaveStatus,
  SheetSaver,
} from '@/lib/sheet-saver';
import { emptySheet, type SheetAction, sheetReducer } from '@/lib/sheet-state';
import { plural } from '@/lib/words';
import spoons from '@/photos/spoons.jpg';
import { Bowl } from './bowl';
import { Brand } from './brand';
import { ClockGuide } from './clock-guide';
import { Confirm } from './confirm';
import { NotesPicker } from './notes-picker';
import { SheetEditor } from './sheet-editor';

const SAVE_WORDS: Record<SaveStatus, string> = {
  saved: 'Saved',
  saving: 'Saving\u2026',
  waiting: 'No connection. Kept on this device.',
  signedOut: 'You are signed out. Sign in in another tab. Your work is kept here.',
  stale: 'This sheet was changed on another device. Load the page again.',
  closed: 'The scoring is closed.',
  refused: 'This sheet could not be saved. Load the page again.',
};

type Props = {
  session: SessionDetail;
  memberId: string;
  /** Opens the scoring at this coffee. */
  firstCoffeeId?: string;
  /** The time of the server when it made this page. */
  renderedAt: number;
};

export function SessionScore({ session, memberId, firstCoffeeId, renderedAt }: Props) {
  const router = useRouter();
  const { protocol, coffees, mySheets } = session;
  // Made once: this object owns the sheets from now on, not the page's props.
  const [saver] = useState(
    () =>
      new SheetSaver({
        start: (mySheets ?? []).map((entry) => ({
          coffeeId: entry.coffeeId,
          entry,
          empty: emptySheet(protocol).sheet,
        })),
        save: (coffeeId, body) =>
          send('PUT', `/v1/sessions/${session.id}/sheets/${coffeeId}`, body),
        store: browserStore(memberId),
        describes: session.describes,
      }),
  );
  const entries = useSyncExternalStore(saver.subscribe, saver.snapshot, saver.snapshot);
  const [current, setCurrent] = useState(
    () =>
      coffees.find((coffee) => coffee.id === firstCoffeeId)?.id ??
      mySheets?.find((s) => s.total === null)?.coffeeId ??
      coffees[0]?.id ??
      '',
  );
  const [active, setActive] = useState<Record<string, string>>({});
  const [isHidden, setHidden] = useState(false);
  const [asking, setAsking] = useState(false);
  const [locking, setLocking] = useState<{ busy: boolean; error?: string }>({ busy: false });

  useEffect(() => {
    window.addEventListener('online', saver.retry);
    return () => window.removeEventListener('online', saver.retry);
  }, [saver]);

  const scores = new Map<string, Score>(
    [...entries].map(([id, entry]) => [id, scoreSheet(protocol, entry.sheet)]),
  );
  const entry = entries.get(current);
  const score = scores.get(current);
  const notes = entry?.notes;
  const colors = useMemo(() => noteColors(notes ?? []), [notes]);
  if (!entry || !score) return null;

  const coffee = coffees.find((c) => c.id === current);
  const code = coffee?.code ?? '';
  const isDone = (id: string) =>
    entries.get(id)?.total != null ||
    (scores.get(id)?.status === 'complete' && openStrengths(entries.get(id)).length === 0);
  const next = coffees.find((c) => !isDone(c.id));
  const state = { sheet: entry.sheet, active: active[current] ?? firstOpen(protocol, entry) };
  const update = (content: Partial<Content>) =>
    saver.change(current, {
      sheet: entry.sheet,
      notes: entry.notes,
      ...(entry.description ? { description: entry.description } : {}),
      ...content,
    });
  const change = (action: SheetAction) => {
    const after = sheetReducer(protocol)(state, action);
    // It goes on by itself only when both answers about this part are there.
    const isHalf = openStrengths(entry).some((id) => id === state.active);
    const next = action.type === 'rate' && isHalf ? state.active : after.active;
    setActive((all) => ({ ...all, [current]: next }));
    if (after.sheet !== state.sheet) update({ sheet: after.sheet });
  };
  const goTo = (id: string) => {
    setCurrent(id);
    window.scrollTo({ top: 0 });
  };

  const lockAll = async () => {
    setLocking({ busy: true });
    if (!(await saver.settle())) {
      const error = 'Not everything is saved yet. Check the connection, then try again.';
      return setLocking({ busy: false, error });
    }
    for (const [coffeeId, { revision, total }] of saver.snapshot()) {
      if (total !== null) continue;
      const path = `/v1/sessions/${session.id}/sheets/${coffeeId}/lock`;
      const answer = await send('POST', path, { revision });
      const locked = LockedSheetSchema.safeParse(answer.ok ? answer.data : null);
      if (!locked.success) {
        const known = { 409: SAVE_WORDS.stale, 423: SAVE_WORDS.closed };
        return setLocking({ busy: false, error: problem(answer.ok ? 0 : answer.status, known) });
      }
      saver.setLocked(coffeeId, locked.data.total);
    }
    router.push(`/sessions/${session.id}`);
    router.refresh();
  };

  return (
    <main className="sheet">
      <header className="sheet-top">
        <Image src={spoons} alt="" priority sizes="(max-width: 860px) 100vw, 60vw" quality={85} />
        <div className="sheet-nav">
          <Brand />
          <Link href={`/sessions/${session.id}`}>Leave the table</Link>
        </div>
        <nav className="codes" aria-label="Coffees">
          {coffees.map((coffee) => (
            <button
              key={coffee.id}
              type="button"
              aria-pressed={coffee.id === current}
              onClick={() => goTo(coffee.id)}
            >
              {coffee.code}
              {isDone(coffee.id) && <Tick />}
            </button>
          ))}
        </nav>
        <div className="sheet-title">
          <h1>{code}</h1>
          <p>{(session.kind === 'open' && coffee?.identity?.name) || session.name}</p>
          {entry.total === null && (
            <ClockGuide session={session} coffeeId={current} renderedAt={renderedAt} />
          )}
        </div>
        <a href="#notes" className="sheet-bowl" aria-label="Choose flavor notes">
          <Bowl seed={seedOfCode(code)} pixels={360} colors={colors} />
        </a>
      </header>

      {entry.total !== null && (
        <p className="locked-note" role="status">
          This sheet is locked. If something is wrong, leave the table and press {'\u201c'}Fix a
          mistake{'\u201d'}.
        </p>
      )}
      <div className="sheet-body" inert={entry.total !== null}>
        <SheetEditor
          protocol={protocol}
          state={state}
          change={change}
          {...(entry.description
            ? {
                describe: {
                  description: entry.description,
                  onChange: (description: Description) => {
                    setActive((all) => ({ ...all, [current]: state.active }));
                    update({ description });
                  },
                },
              }
            : {})}
        />
      </div>
      <div inert={entry.total !== null}>
        <NotesPicker
          key={current}
          notes={entry.notes}
          onChange={(chosen) => update({ notes: chosen })}
          bowl={<Bowl seed={seedOfCode(code)} pixels={520} colors={colors} />}
        />
      </div>

      <footer className="result">
        <div>
          <strong>{isHidden ? '\u2022\u2022\u2022' : totalOf(entry, score)}</strong>
          <span aria-live="polite">{hintOf(entry, score)}</span>
          <button type="button" className="link" onClick={() => setHidden(!isHidden)}>
            {isHidden ? 'Show score' : 'Hide score'}
          </button>
        </div>
        {next ? (
          <button
            type="button"
            className="button"
            disabled={!isDone(current)}
            onClick={() => goTo(next.id)}
          >
            Next coffee
          </button>
        ) : (
          <button
            type="button"
            className="button"
            disabled={coffees.every((c) => entries.get(c.id)?.total != null)}
            onClick={() => {
              setLocking({ busy: false });
              setAsking(true);
            }}
          >
            Lock my sheets
          </button>
        )}
      </footer>

      {asking && (
        <Confirm
          title="Lock all your sheets?"
          action="Lock them"
          busy={locking.busy}
          error={locking.error}
          onConfirm={lockAll}
          onClose={() => setAsking(false)}
        >
          <p>
            This makes your scores for{' '}
            {plural(coffees.filter((c) => entries.get(c.id)?.total == null).length, 'coffee')}{' '}
            final. After this, only the host can open a sheet again.
          </p>
        </Confirm>
      )}
    </main>
  );
}

/** The parts whose strength is still open. None at a table where nothing is described. */
const openStrengths = (entry: Entry | undefined) =>
  entry?.description && entry.total === null ? missingStrengths(entry.description) : [];

function firstOpen(protocol: SessionDetail['protocol'], entry: Entry) {
  const scales = protocol.sections.filter((s) => s.kind === 'scale');
  const open = scales.find(
    ({ id }) =>
      entry.sheet.ratings[id] === undefined || openStrengths(entry).some((part) => part === id),
  );
  return (open ?? scales.at(-1))?.id ?? '';
}

const totalOf = (entry: Entry, score: Score) => {
  if (entry.total !== null) return entry.total.toFixed(2);
  return score.status === 'complete' ? score.total.toFixed(2) : '\u2013';
};

function hintOf(entry: Entry, score: Score): string {
  if (entry.total !== null) return 'Locked';
  if (!['saved', 'saving'].includes(entry.status)) return SAVE_WORDS[entry.status];
  const strengths = openStrengths(entry).length;
  if (score.status === 'complete') {
    return strengths > 0
      ? `Say how strong ${plural(strengths, 'part')} ${strengths === 1 ? 'is' : 'are'}`
      : SAVE_WORDS[entry.status];
  }
  const open = score.missing.filter((m) => m !== 'defectType').length;
  return open === 0 ? 'Choose the kind of defect' : `${open} left to rate`;
}

function Tick() {
  return (
    <svg width="13" height="13" viewBox="0 0 14 14" role="img" aria-label="scored">
      <path
        d="M2 7.5 5.5 11 12 3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
