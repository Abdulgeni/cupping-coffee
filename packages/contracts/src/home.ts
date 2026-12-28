import { z } from 'zod';
import { CoffeeIdentitySchema, ProcessSchema, SessionSummarySchema } from './sessions.js';
import { isDue } from './tables.js';

/** The first screen: what waits for this person, and what the lab found last. */

const id = z.string();
const count = z.number().int();

export const HomeSchema = z.object({
  /** Tables that are still open, newest first, and at most twelve. */
  tables: z.array(SessionSummarySchema),
  /** Locked sheets that a cupper wants to correct, at the tables of this person. */
  asks: z.array(z.object({ sessionId: id, sessionName: z.string(), count })),
  /** The lots in the store. Null for a cupper, who must not see them. */
  lots: z
    .object({
      steps: z.object({ grade: count, roast: count, cup: count, decide: count, done: count }),
      /** The ones that wait for a decision, and at most five. */
      toDecide: z.array(
        z.object({
          id,
          name: z.string(),
          region: z.string(),
          process: ProcessSchema,
          average: z.number(),
        }),
      ),
    })
    .nullable(),
  /** The coffees of the last tables, best first at each table, and at most six. */
  latest: z.array(
    z.object({
      coffeeId: id,
      sessionId: id,
      sessionName: z.string(),
      revealedAt: z.iso.datetime(),
      identity: CoffeeIdentitySchema,
      average: z.number(),
      notes: z.array(z.object({ id, count })),
    }),
  ),
});
export type Home = z.infer<typeof HomeSchema>;

export type Todo =
  | { kind: 'swap'; sessionId: string; name: string }
  | { kind: 'score'; sessionId: string; name: string; left: number }
  | { kind: 'ask'; sessionId: string; name: string; count: number }
  | { kind: 'reveal'; sessionId: string; name: string }
  | { kind: 'decide'; lotId: string; name: string; average: number };

/**
 * What waits for this person, the most urgent first: nobody can start before the codes are on, a cup gets cold, a cupper waits for an
 * answer, a table waits for its names, and a lot can wait until tomorrow. The phone app has
 * the same rule in `lib/core/home.dart`, and `test/home.json` checks both.
 */
export function todosOf({ tables, asks, lots }: Home, mayDecide: boolean, now: number): Todo[] {
  const isReady = (table: Home['tables'][number]) =>
    table.isHost && table.expected > 0 && table.locked === table.expected;
  const due = tables.filter((table) => isDue(table.heldAt, now));
  return [
    ...due
      .filter((table) => table.waitsForCodes && table.isHelper)
      .map(({ id: sessionId, name }) => ({ kind: 'swap' as const, sessionId, name })),
    ...due.flatMap(({ id: sessionId, name, mineLeft, waitsForCodes }) =>
      mineLeft && !waitsForCodes
        ? [{ kind: 'score' as const, sessionId, name, left: mineLeft }]
        : [],
    ),
    ...asks.map(({ sessionId, sessionName, count: many }) => ({
      kind: 'ask' as const,
      sessionId,
      name: sessionName,
      count: many,
    })),
    ...tables
      .filter(isReady)
      .map(({ id: sessionId, name }) => ({ kind: 'reveal' as const, sessionId, name })),
    ...(mayDecide && lots ? lots.toDecide : []).map(({ id: lotId, name, average }) => ({
      kind: 'decide' as const,
      lotId,
      name,
      average,
    })),
  ];
}
