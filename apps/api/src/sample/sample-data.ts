import { randomUUID } from 'node:crypto';
import {
  type Member,
  NewDecisionSchema,
  NewEcxSchema,
  NewGradingSchema,
  NewLotSchema,
  NewSessionSchema,
  SaveRoastSchema,
  SaveSheetSchema,
} from '@addis/contracts';
import { and, asc, eq, inArray, isNull, notInArray, or } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { cuppingSession, lot, sessionCoffee, sessionCupper, user } from '../db/schema.js';
import { FormsService } from '../forms/forms.service.js';
import { DecisionsService } from '../lots/decisions.service.js';
import { EcxService } from '../lots/ecx.service.js';
import { GradingsService } from '../lots/gradings.service.js';
import { LotsService } from '../lots/lots.service.js';
import { RoastsService } from '../lots/roasts.service.js';
import { SessionsService } from '../sessions/sessions.service.js';

/*
 * Example coffees to show the lab to somebody. Everything has a fixed id, so that taking
 * it out again removes exactly this and nothing that the team made.
 */
const fixed = (kind: number, n: number) =>
  `5a3b1e00-000${kind}-4000-8000-${String(n).padStart(12, '0')}`;

const COFFEES = [
  ['Kochere Hafursa', 'Yirgacheffe', 'Kochere', 'washed', 'Heirloom', 120, '1', 7],
  ['Uraga Solomo', 'Guji', 'Uraga', 'natural', '74110', 80, '1', 6.6],
  ['Bensa Bombe', 'Sidama', 'Bensa', 'natural', '74158', 200, '2', 6.3],
  ['Limu Kossa', 'Limu', 'Limu Kossa', 'washed', 'Heirloom', 60, '2', 5.6],
  ['Gera Forest', 'Jimma', 'Gera', 'honey', 'Gesha 1931', 18, null, 6.85],
  ['Harrar Bedeno', 'Harrar', 'Bedeno', 'natural', 'Heirloom', 150, '4', 5.4],
  ['Gedeb Worka', 'Yirgacheffe', 'Gedeb', 'anaerobic', 'Kurume', 40, '1', 6.45],
] as const;

/** Nobody can sign in as these: they have no password, and the address cannot exist. */
const CUPPERS = [
  ['sample-cupper-1', 'Hanna (sample)', 'cupper', [0, 0, 1]],
  ['sample-cupper-2', 'Dawit (sample)', 'cupper', [0, -1, 0]],
  ['sample-cupper-3', 'Selam (sample)', 'judge', [1, 0, 0]],
] as const;

const PARTS = [
  'fragrance',
  'aroma',
  'flavor',
  'aftertaste',
  'acidity',
  'sweetness',
  'mouthfeel',
  'overall',
] as const;

const NOTES = [
  ['jasmine', 'lemon', 'bergamot'],
  ['orange', 'honey'],
  ['jasmine', 'honey'],
  ['lemon'],
  ['bergamot', 'orange'],
  ['honey'],
  ['jasmine', 'lemon'],
];

const lotIds = COFFEES.map((_, i) => fixed(1, i + 1));
const sessionIds = [1, 2, 3].map((n) => fixed(2, n));
const cupperIds = CUPPERS.map(([id]) => id as string);
const DAY = 24 * 60 * 60_000;

export class SampleError extends Error {}

/** Takes the examples out. It stops when the team has used one of them for its own work. */
export async function removeSample(db: Db): Promise<void> {
  await db.transaction(async (tx) => {
    const [used] = await tx
      .select({ name: cuppingSession.name })
      .from(cuppingSession)
      .leftJoin(sessionCoffee, eq(sessionCoffee.sessionId, cuppingSession.id))
      .leftJoin(sessionCupper, eq(sessionCupper.sessionId, cuppingSession.id))
      .where(
        and(
          notInArray(cuppingSession.id, sessionIds),
          or(inArray(sessionCoffee.lotId, lotIds), inArray(sessionCupper.memberId, cupperIds)),
        ),
      )
      .limit(1);
    if (used) {
      throw new SampleError(
        `Your session "${used.name}" uses a sample coffee or a sample cupper. Nothing was removed.`,
      );
    }
    // Guests that somebody invited to a sample table go with it.
    const guests = await tx
      .select({ id: user.id })
      .from(sessionCupper)
      .innerJoin(user, eq(user.id, sessionCupper.memberId))
      .where(and(inArray(sessionCupper.sessionId, sessionIds), eq(user.role, 'guest')));
    await tx.delete(cuppingSession).where(inArray(cuppingSession.id, sessionIds));
    await tx.delete(lot).where(inArray(lot.id, lotIds));
    await tx
      .delete(user)
      .where(inArray(user.id, [...cupperIds, ...guests.map((guest) => guest.id)]));
  });
}

/** Puts the examples in, fresh. Running it again starts them over. */
export async function addSample(db: Db): Promise<void> {
  const [admin] = await db
    .select()
    .from(user)
    .where(and(eq(user.role, 'admin'), isNull(user.leftAt)))
    .orderBy(asc(user.createdAt))
    .limit(1);
  if (!admin) throw new SampleError('There is no admin yet. Run: bash scripts/create-owner.sh');
  const owner: Member = { id: admin.id, name: admin.name, email: admin.email, role: 'admin' };

  await removeSample(db);

  const forms = new FormsService(db);
  const roasts = new RoastsService(db);
  const gradings = new GradingsService(db);
  const ecx = new EcxService(db);
  const lots = new LotsService(db, gradings, ecx, roasts, new DecisionsService(db), forms);
  const sessions = new SessionsService(db, roasts, forms);

  const cuppers: Member[] = CUPPERS.map(([id, name, role]) => ({
    id,
    name,
    email: `${id}@sample.invalid`,
    role,
  }));
  await db.insert(user).values(cuppers.map((c) => ({ ...c, emailVerified: false })));

  for (const [i, [name, region, place, process, variety, bags, grade]] of COFFEES.entries()) {
    const id = lotIds[i] as string;
    await lots.create(
      NewLotSchema.parse({
        id,
        lot: {
          name: `${name} (sample)`,
          region,
          place,
          station: '',
          process,
          variety,
          altitudeFrom: 1750 + i * 40,
          altitudeTo: 1950 + i * 40,
          harvest: 2026,
          grade,
          bags,
          bagKg: 60,
          moisture: null,
          reference: `SAMPLE-${i + 1}`,
          remarks: 'An example to show the lab. It is not a real lot.',
        },
      }),
      owner,
    );
    if (i < 5) {
      const green = {
        defects: i === 2 ? { fullBlack: 1, shell: 3 } : { shell: 2 + i },
        screens: { '16': 200, '14': 120, below: 30 },
        moisture: [10.6, 10.8, 11.1, 11.4, 10.9][i],
        waterActivity: 0.55,
        color: null,
        isOdorClean: true,
        remarks: '',
      };
      const grading = { id: randomUUID(), ago: (7 - i) * DAY, green };
      await gradings.add(id, NewGradingSchema.parse(grading), owner);
    }
    if (i < 6) {
      const roast = {
        greenGrams: 100,
        roastedGrams: 86,
        seconds: 560 + i * 8,
        firstCrack: 450,
        color: i === 3 ? 58 : 63,
        problems: [],
        remarks: '',
      };
      await roasts.save(id, randomUUID(), SaveRoastSchema.parse({ ago: DAY, roast }), owner);
    }
    if (i < 3) {
      const washed = process === 'washed';
      const sheet = {
        kind: washed ? 'washed' : 'unwashed',
        primary: 1 + i,
        secondaryGrams: 10,
        shape: washed ? 'good' : null,
        color: washed ? 'bluish' : null,
        odor: 'clean',
        cleanness: 'clean',
        acidity: 'mediumPointed',
        body: 'mediumFull',
        flavor: ['good', 'fairlyGood', 'average'][i],
        moisture: 10.8,
        screen14: 92,
        remarks: '',
      };
      await ecx.add(id, NewEcxSchema.parse({ id: randomUUID(), ago: 0, sheet }), owner);
    }
  }

  const table = async (
    n: number,
    name: string,
    coffees: number[],
    withOwner: boolean,
    daysAgo: number | null,
  ) => {
    const id = sessionIds[n - 1] as string;
    const scorers = withOwner ? cuppers.slice(0, 2) : cuppers;
    await sessions.create(
      NewSessionSchema.parse({
        id,
        name: `${name} (sample)`,
        protocolId: 'cva-affective',
        coffees: coffees.map((i) => ({ lotId: lotIds[i] })),
        cupperIds: [...scorers.map((c) => c.id), ...(withOwner ? [owner.id] : [])],
        describes: true,
      }),
      owner,
    );
    const onTable = await db
      .select({ id: sessionCoffee.id, lotId: sessionCoffee.lotId })
      .from(sessionCoffee)
      .where(eq(sessionCoffee.sessionId, id));
    for (const [c, cupper] of scorers.entries()) {
      for (const coffee of onTable) {
        const i = lotIds.indexOf(coffee.lotId as string);
        const base = COFFEES[i]?.[7] ?? 7;
        const lean = CUPPERS[c]?.[3] ?? [0, 0, 0];
        // A little up and down between the parts, as a real cupper would have.
        const rating = (p: number) => {
          const wobble = ((p + i + c) % 4) * 0.25 - 0.375;
          return Math.max(3, Math.min(9, Math.round(base + wobble + (lean[(p + i) % 3] ?? 0) / 2)));
        };
        const ratings = Object.fromEntries(PARTS.map((part, p) => [part, rating(p)]));
        const strengths = Object.fromEntries(
          PARTS.slice(0, 7).map((part, p) => [part, Math.min(15, rating(p) + 3 + ((p + c) % 3))]),
        );
        const body = SaveSheetSchema.parse({
          sheet: {
            protocolId: 'cva-affective',
            protocolVersion: 1,
            ratings,
            cups: Array.from({ length: 5 }, () => ({ mark: 'same', failed: [] })),
          },
          notes: NOTES[i],
          description: { strengths, tastes: ['sweet', 'sour'], feels: ['smooth'] },
          revision: 0,
        });
        await sessions.save(id, coffee.id, cupper, body);
        await sessions.lock(id, coffee.id, cupper, 1);
      }
    }
    if (daysAgo === null) return;
    await sessions.reveal(id, owner);
    const at = new Date(Date.now() - daysAgo * DAY);
    await db
      .update(cuppingSession)
      .set({ createdAt: at, revealedAt: at })
      .where(eq(cuppingSession.id, id));
  };

  await table(1, 'Arrivals table', [0, 1, 2, 3, 4], false, 9);
  await table(2, 'Sidama and Harrar', [2, 5, 6], false, 2);
  // Still blind: the admin scores it live, and then shows the names.
  await table(3, 'Live demo table', [0, 3, 4], true, null);

  for (const [i, verdict, reason] of [
    [0, 'approved', 'Clean, sweet and floral. Ready for the buyers.'],
    [3, 'hold', 'The roast was too dark. Roast and cup it again.'],
  ] as const) {
    const id = lotIds[i] as string;
    const found = await lots.detail(id, owner);
    const basis = {
      score: found.cuppings.find((c) => c.average !== null)?.coffeeId ?? null,
      ecx: found.ecx[0]?.id ?? null,
      green: found.gradings[0]?.id ?? null,
    };
    const decision = { id: randomUUID(), ago: 0, verdict, reason, basis };
    await lots.decide(id, NewDecisionSchema.parse(decision), owner);
  }
}
