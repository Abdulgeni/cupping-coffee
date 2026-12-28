import { NotesSchema, ProtocolSchema, SheetSchema } from '@addis/protocols';
import { z } from 'zod';
import { PageQuerySchema, pageOf } from './accounts.js';
import { RecipeSchema, STANDARD_RECIPE } from './clock.js';
import { DescribedSchema, DescriptionSchema } from './description.js';
import { SampleRoastSchema } from './roast.js';
import { CategorySchema, CodeStyleSchema, TableKindSchema } from './tables.js';

/** Cupping sessions. A coffee's name is null for everyone who must stay blind. */

const id = z.string().min(1).max(64);
const text = (max: number) => z.string().trim().max(max);

export const ProcessSchema = z.enum(['washed', 'natural', 'honey', 'anaerobic', 'other']);

export const CoffeeIdentitySchema = z.object({
  name: text(80).min(1),
  origin: text(80),
  process: ProcessSchema,
  /** The lot it came from, when it was chosen from the list of lots. */
  lotId: id.nullable(),
});

/** Either one of the lots, or a coffee that is typed in for this table only. */
export const NewCoffeeSchema = z.union([
  /** Without a roast, nobody knows how the sample was roasted. */
  z.strictObject({ lotId: id, roastId: id.nullable().default(null) }),
  CoffeeIdentitySchema.omit({ lotId: true }).strict(),
]);

/** When the table takes place. Null means as soon as it is set. */
const HeldAtSchema = z.iso.datetime().nullable();

export const NewSessionSchema = z
  .strictObject({
    /** Chosen by the sender. Sending it again after a lost answer makes no second session. */
    id: z.uuid().optional(),
    name: text(80).min(1),
    protocolId: id,
    coffees: z.array(NewCoffeeSchema).min(1).max(12),
    cupperIds: z
      .array(id)
      .min(1)
      .max(20)
      .refine((ids) => new Set(ids).size === ids.length, 'The same person twice'),
    /** An older phone app does not send one. Then it is the standard recipe. */
    recipe: RecipeSchema.default(STANDARD_RECIPE),
    /** Cuppers also say how strong each part is. An older phone app does not know this. */
    describes: z.boolean().default(false),
    /** An older phone app does not send the four below. Then it is a blind table for now. */
    kind: TableKindSchema.default('blind'),
    codes: CodeStyleSchema.default('digits'),
    category: CategorySchema.nullable().default(null),
    heldAt: HeldAtSchema.default(null),
    /** Swaps the tags for the codes at a double-blind table. */
    helperId: id.nullable().default(null),
  })
  .refine(({ kind, helperId }) => (kind === 'double') === (helperId !== null), {
    message: 'A double-blind table needs a helper, and no other table has one',
    path: ['helperId'],
  });

/** What the host can still change after the table is set. */
export const SessionChangeSchema = z.strictObject({
  name: text(80).min(1),
  category: CategorySchema.nullable(),
  heldAt: HeldAtSchema,
});

export const SessionStatusSchema = z.enum(['scoring', 'revealed']);

export const SessionSummarySchema = z.object({
  id,
  name: z.string(),
  status: SessionStatusSchema,
  createdAt: z.iso.datetime(),
  kind: TableKindSchema,
  category: CategorySchema.nullable(),
  heldAt: HeldAtSchema,
  /** A double-blind table where the helper has not put the codes on yet. */
  waitsForCodes: z.boolean(),
  isHelper: z.boolean(),
  isHost: z.boolean(),
  coffees: z.number().int(),
  /** Locked sheets of the whole panel, out of all that are expected. */
  locked: z.number().int(),
  expected: z.number().int(),
  /** Coffees that this person still has to lock. Null when they do not cup here. */
  mineLeft: z.number().int().nullable(),
});

export const MySheetSchema = z.object({
  coffeeId: id,
  sheet: SheetSchema.nullable(),
  notes: NotesSchema,
  /** How strong each part is. Null when nothing was written down. */
  description: DescriptionSchema.nullable(),
  /** Goes up with every save, so two devices cannot overwrite each other. */
  revision: z.number().int(),
  /** The final score, once this sheet is locked. */
  total: z.number().nullable(),
  /** Asked: waits for the host. Opened: can be changed again, and is not locked yet. */
  correction: z.enum(['asked', 'opened']).nullable(),
});

/** Why somebody wants to change a sheet that is locked. The whole table reads it later. */
export const AskCorrectionSchema = z.strictObject({ reason: text(200).min(1) });

/** Why the host keeps the scores of one cupper out of the averages. Anyone can see it. */
export const LeaveOutSchema = z.strictObject({ reason: text(200).min(1) });

const LeftOutSchema = z
  .object({ reason: z.string(), by: z.string(), at: z.iso.datetime() })
  .nullable()
  // An older server does not send it.
  .default(null);

/** The host adds a guest by name. The id is chosen by the sender, like a new session. */
export const NewGuestSchema = z.strictObject({ id: z.uuid().optional(), name: text(60).min(1) });

/** The secret of a guest link. It is shown once, and a new one replaces the old one. */
export const GuestLinkSchema = z.object({
  id,
  name: z.string(),
  token: z.string(),
  /** The whole address to send. The secret is after #, so no server log ever holds it. */
  link: z.string(),
});

/** What a guest sends from the link, and where it takes them. */
export const GuestEntrySchema = z.strictObject({ token: z.string().min(20).max(100) });
export const GuestTableSchema = z.object({ sessionId: id });

export const SessionDetailSchema = z.object({
  id,
  name: z.string(),
  status: SessionStatusSchema,
  revealedAt: z.iso.datetime().nullable(),
  kind: TableKindSchema,
  category: CategorySchema.nullable(),
  heldAt: HeldAtSchema,
  isHost: z.boolean(),
  /** Only at a double-blind table: who swaps the tags for the codes, and when that was done. */
  helper: z
    .object({ id, name: z.string(), isMe: z.boolean(), doneAt: z.iso.datetime().nullable() })
    .nullable(),
  /**
   * Which name has which tag. Only for the host of a double-blind table. It has no code and
   * no id of the coffee, so nothing here connects a name to a code.
   */
  nameTags: z
    .array(
      z.object({
        tag: z.string(),
        identity: CoffeeIdentitySchema,
        roast: SampleRoastSchema.nullable(),
      }),
    )
    .nullable(),
  /** Which tag gets which code. Only for the helper, and without any name. */
  codeTags: z.array(z.object({ tag: z.string(), code: z.string() })).nullable(),
  protocol: ProtocolSchema,
  /** Null for a session from before the recipes. */
  recipe: RecipeSchema.nullable(),
  /** Whether the cuppers also describe the coffees. */
  describes: z.boolean(),
  coffees: z.array(
    z.object({
      id,
      code: z.string(),
      identity: CoffeeIdentitySchema.nullable(),
      /** As hidden as the name, because the time of a roast can give a coffee away. */
      roast: SampleRoastSchema.nullable(),
      /** When the water went in. */
      pouredAt: z.iso.datetime().nullable(),
    }),
  ),
  cuppers: z.array(
    z.object({
      id,
      name: z.string(),
      locked: z.number().int(),
      /** Came through a link, without an account. */
      isGuest: z.boolean().default(false),
      leftOut: LeftOutSchema,
      /** Sheets that this cupper wants to correct. Always empty for everyone but the host. */
      asks: z.array(z.object({ id, coffeeId: id, reason: z.string() })),
    }),
  ),
  mySheets: z.array(MySheetSchema).nullable(),
});

export const SaveSheetSchema = z.strictObject({
  sheet: SheetSchema,
  notes: NotesSchema,
  /** Left out by an older phone app. Then the saved one stays. */
  description: DescriptionSchema.optional(),
  revision: z.number().int().min(0),
});
export const LockSheetSchema = z.strictObject({ revision: z.number().int().min(1) });
export const SavedSheetSchema = z.object({ revision: z.number().int() });
export const LockedSheetSchema = z.object({ total: z.number() });

const RatingsSchema = z.record(z.string(), z.number());

export const SessionResultsSchema = z.object({
  coffees: z.array(
    z.object({
      id,
      code: z.string(),
      identity: CoffeeIdentitySchema,
      /** The average of the blind scores. Null when nobody locked this coffee. */
      average: z.number().nullable(),
      notes: z.array(z.object({ id: z.string(), count: z.number().int() })),
      /** The average of the blind cuppers for each rating of the form. */
      profile: RatingsSchema,
      /** Cups that the blind cuppers found clean and even, out of all their cups. */
      cups: z.object({ clean: z.number().int(), total: z.number().int() }),
      /** What the blind cuppers found together. Null when nobody described the coffee. */
      described: DescribedSchema.nullable(),
      scores: z.array(
        z.object({
          cupperId: id,
          total: z.number(),
          ratings: RatingsSchema,
          strengths: RatingsSchema,
        }),
      ),
    }),
  ),
  kind: TableKindSchema,
  /**
   * Whether the scores of this cupper make the average. At a blind table the host knew the
   * names, so those do not. At an open table everybody counts, but only inside that table.
   */
  cuppers: z.array(
    z.object({
      id,
      name: z.string(),
      /** Whether these scores count. False also when the host left this cupper out. */
      isBlind: z.boolean(),
      isGuest: z.boolean().default(false),
      leftOut: LeftOutSchema,
    }),
  ),
  /** Sheets that were opened again after their lock, in the order in which it happened. */
  corrections: z.array(
    z.object({
      id,
      coffeeId: id,
      cupperId: id,
      reason: z.string(),
      before: z.number(),
      /** Null when the sheet was not locked again before the reveal. */
      after: z.number().nullable(),
      openedBy: z.string().nullable(),
      openedAt: z.iso.datetime(),
    }),
  ),
});

export const SessionPageSchema = pageOf(SessionSummarySchema);
export const SessionQuerySchema = PageQuerySchema.extend({
  /** Only the name of the table. Finding it by a coffee would tell what is on it. */
  find: text(80).default(''),
  status: SessionStatusSchema.optional(),
  category: CategorySchema.optional(),
});

export type Process = z.infer<typeof ProcessSchema>;
export type CoffeeIdentity = z.infer<typeof CoffeeIdentitySchema>;
export type NewCoffee = z.infer<typeof NewCoffeeSchema>;
export type NewSession = z.infer<typeof NewSessionSchema>;
export type SessionChange = z.infer<typeof SessionChangeSchema>;
export type SessionSummary = z.infer<typeof SessionSummarySchema>;
export type SessionDetail = z.infer<typeof SessionDetailSchema>;
export type MySheet = z.infer<typeof MySheetSchema>;
export type SaveSheet = z.infer<typeof SaveSheetSchema>;
export type AskCorrection = z.infer<typeof AskCorrectionSchema>;
export type LockSheet = z.infer<typeof LockSheetSchema>;
export type LeaveOut = z.infer<typeof LeaveOutSchema>;
export type NewGuest = z.infer<typeof NewGuestSchema>;
export type GuestLink = z.infer<typeof GuestLinkSchema>;
export type GuestEntry = z.infer<typeof GuestEntrySchema>;
export type GuestTable = z.infer<typeof GuestTableSchema>;
export type SavedSheet = z.infer<typeof SavedSheetSchema>;
export type LockedSheet = z.infer<typeof LockedSheetSchema>;
export type SessionResults = z.infer<typeof SessionResultsSchema>;
export type SessionPage = z.infer<typeof SessionPageSchema>;
export type SessionQuery = z.infer<typeof SessionQuerySchema>;
