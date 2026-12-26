import { NotesSchema, ProtocolSchema, SheetSchema } from '@addis/protocols';
import { z } from 'zod';
import { pageOf } from './accounts.js';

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
  z.strictObject({ lotId: id }),
  CoffeeIdentitySchema.omit({ lotId: true }).strict(),
]);

export const NewSessionSchema = z.strictObject({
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
});

export const SessionStatusSchema = z.enum(['scoring', 'revealed']);

export const SessionSummarySchema = z.object({
  id,
  name: z.string(),
  status: SessionStatusSchema,
  createdAt: z.iso.datetime(),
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
  /** Goes up with every save, so two devices cannot overwrite each other. */
  revision: z.number().int(),
  /** The final score, once this sheet is locked. */
  total: z.number().nullable(),
});

export const SessionDetailSchema = z.object({
  id,
  name: z.string(),
  status: SessionStatusSchema,
  revealedAt: z.iso.datetime().nullable(),
  isHost: z.boolean(),
  protocol: ProtocolSchema,
  coffees: z.array(z.object({ id, code: z.string(), identity: CoffeeIdentitySchema.nullable() })),
  cuppers: z.array(z.object({ id, name: z.string(), locked: z.number().int() })),
  mySheets: z.array(MySheetSchema).nullable(),
});

export const SaveSheetSchema = z.strictObject({
  sheet: SheetSchema,
  notes: NotesSchema,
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
      scores: z.array(z.object({ cupperId: id, total: z.number(), ratings: RatingsSchema })),
    }),
  ),
  /** A cupper who made the session knew the names, so their scores are not counted. */
  cuppers: z.array(z.object({ id, name: z.string(), isBlind: z.boolean() })),
});

export const SessionPageSchema = pageOf(SessionSummarySchema);

export type Process = z.infer<typeof ProcessSchema>;
export type CoffeeIdentity = z.infer<typeof CoffeeIdentitySchema>;
export type NewCoffee = z.infer<typeof NewCoffeeSchema>;
export type NewSession = z.infer<typeof NewSessionSchema>;
export type SessionSummary = z.infer<typeof SessionSummarySchema>;
export type SessionDetail = z.infer<typeof SessionDetailSchema>;
export type MySheet = z.infer<typeof MySheetSchema>;
export type SaveSheet = z.infer<typeof SaveSheetSchema>;
export type LockSheet = z.infer<typeof LockSheetSchema>;
export type SavedSheet = z.infer<typeof SavedSheetSchema>;
export type LockedSheet = z.infer<typeof LockedSheetSchema>;
export type SessionResults = z.infer<typeof SessionResultsSchema>;
export type SessionPage = z.infer<typeof SessionPageSchema>;
