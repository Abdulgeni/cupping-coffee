import type {
  Basis,
  Category,
  Description,
  EcxSheet,
  Facts,
  Grade,
  Green,
  LotVerdict,
  OwnFormContent,
  Process,
  Recipe,
  Roast,
  Role,
  TableKind,
} from '@addis/contracts';
import type { Sheet } from '@addis/protocols';
import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

const time = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => time('created_at').defaultNow().notNull();
const updatedAt = () =>
  time('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull();

// The first five tables are the ones Better Auth expects.
export const user = pgTable(
  'user',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    email: text('email').notNull().unique(),
    emailVerified: boolean('email_verified').default(false).notNull(),
    image: text('image'),
    // A guest is somebody outside the lab who scores one table through a link.
    role: text('role').$type<Role | 'guest'>().notNull(),
    // Somebody who left keeps this row, because their old scores need a name.
    leftAt: time('left_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [check('user_role_check', sql`${t.role} in ('admin', 'judge', 'cupper', 'guest')`)],
);

export const session = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    token: text('token').notNull().unique(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    expiresAt: time('expires_at').notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('session_user_id_idx').on(t.userId)],
);

export const account = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: time('access_token_expires_at'),
    refreshTokenExpiresAt: time('refresh_token_expires_at'),
    scope: text('scope'),
    password: text('password'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('account_user_id_idx').on(t.userId),
    uniqueIndex('account_provider_account_idx').on(t.providerId, t.accountId),
  ],
);

export const verification = pgTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: time('expires_at').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('verification_identifier_idx').on(t.identifier)],
);

export const rateLimit = pgTable('rate_limit', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  count: integer('count').notNull(),
  lastRequest: bigint('last_request', { mode: 'number' }).notNull(),
});

/** The only way into the lab. Nobody can create an account without one. */
export const invite = pgTable(
  'invite',
  {
    id: text('id').primaryKey(),
    email: text('email').notNull(),
    role: text('role').$type<Role>().notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    invitedBy: text('invited_by').references(() => user.id, { onDelete: 'set null' }),
    expiresAt: time('expires_at').notNull(),
    acceptedAt: time('accepted_at'),
    createdAt: createdAt(),
  },
  (t) => [
    check('invite_role_check', sql`${t.role} in ('admin', 'judge', 'cupper')`),
    index('invite_invited_by_idx').on(t.invitedBy),
    uniqueIndex('invite_open_email_idx').on(t.email).where(sql`${t.acceptedAt} is null`),
  ],
);

/** A way back in for somebody who forgot their password. One for each person at a time. */
export const passwordLink = pgTable('password_link', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: time('expires_at').notNull(),
});

/** Green coffee in the store. It keeps its history over every table it was on. */
export const lot = pgTable(
  'lot',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    region: text('region').notNull(),
    place: text('place').notNull(),
    station: text('station').notNull(),
    process: text('process').$type<Process>().notNull(),
    variety: text('variety').notNull(),
    altitudeFrom: integer('altitude_from'),
    altitudeTo: integer('altitude_to'),
    harvest: integer('harvest'),
    grade: text('grade').$type<Grade>(),
    bags: integer('bags'),
    bagKg: doublePrecision('bag_kg').notNull(),
    moisture: doublePrecision('moisture'),
    reference: text('reference').notNull(),
    remarks: text('remarks').notNull(),
    awayAt: time('away_at'),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('lot_created_idx').on(t.createdAt, t.id),
    index('lot_created_by_idx').on(t.createdBy),
  ],
);

/** One look at the green beans of a lot. It is never changed, and the newest one counts. */
export const greenGrading = pgTable(
  'green_grading',
  {
    id: text('id').primaryKey(),
    lotId: text('lot_id')
      .notNull()
      .references(() => lot.id, { onDelete: 'cascade' }),
    green: jsonb('green').$type<Green>().notNull(),
    gradedBy: text('graded_by').references(() => user.id, { onDelete: 'set null' }),
    // The time at the table, which can be long before the server heard of it.
    gradedAt: time('graded_at').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('green_grading_lot_idx').on(t.lotId, t.gradedAt),
    index('green_grading_by_idx').on(t.gradedBy),
  ],
);

/** One ECX sheet of a lot. It is never changed, and the newest one counts. */
export const ecxSheet = pgTable(
  'ecx_sheet',
  {
    id: text('id').primaryKey(),
    lotId: text('lot_id')
      .notNull()
      .references(() => lot.id, { onDelete: 'cascade' }),
    sheet: jsonb('sheet').$type<EcxSheet>().notNull(),
    gradedBy: text('graded_by').references(() => user.id, { onDelete: 'set null' }),
    gradedAt: time('graded_at').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('ecx_sheet_lot_idx').on(t.lotId, t.gradedAt),
    index('ecx_sheet_by_idx').on(t.gradedBy),
  ],
);

/** What the lab decided about a lot. It is never changed, and the newest one counts. */
export const lotDecision = pgTable(
  'lot_decision',
  {
    id: text('id').primaryKey(),
    lotId: text('lot_id')
      .notNull()
      .references(() => lot.id, { onDelete: 'cascade' }),
    verdict: text('verdict').$type<LotVerdict>().notNull(),
    reason: text('reason').notNull(),
    basis: jsonb('basis').$type<Basis>().notNull(),
    // A copy of what the lab knew, because the lot goes on changing.
    facts: jsonb('facts').$type<Facts>().notNull(),
    decidedBy: text('decided_by').references(() => user.id, { onDelete: 'set null' }),
    decidedAt: time('decided_at').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    check('lot_decision_verdict_check', sql`${t.verdict} in ('approved', 'hold', 'rejected')`),
    index('lot_decision_lot_idx').on(t.lotId, t.decidedAt),
    index('lot_decision_by_idx').on(t.decidedBy),
  ],
);

/** One roast of a sample. It can be completed later, because the color is measured later. */
export const sampleRoast = pgTable(
  'sample_roast',
  {
    id: text('id').primaryKey(),
    lotId: text('lot_id')
      .notNull()
      .references(() => lot.id, { onDelete: 'cascade' }),
    roast: jsonb('roast').$type<Roast>().notNull(),
    roastedBy: text('roasted_by').references(() => user.id, { onDelete: 'set null' }),
    roastedAt: time('roasted_at').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('sample_roast_lot_idx').on(t.lotId, t.roastedAt),
    index('sample_roast_by_idx').on(t.roastedBy),
  ],
);

export const cuppingSession = pgTable(
  'cupping_session',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    protocolId: text('protocol_id').notNull(),
    // A session keeps the form version it started with, so old results never change.
    protocolVersion: integer('protocol_version').notNull(),
    // Null for a session from before the recipes.
    recipe: jsonb('recipe').$type<Recipe>(),
    // Whether the cuppers also say how strong each part is.
    describes: boolean('describes').default(false).notNull(),
    kind: text('kind').$type<TableKind>().default('blind').notNull(),
    category: text('category').$type<Category>(),
    // When the table takes place. Null means as soon as it was set.
    heldAt: time('held_at'),
    status: text('status').$type<'scoring' | 'revealed'>().default('scoring').notNull(),
    hostId: text('host_id')
      .notNull()
      .references(() => user.id),
    // Swaps the tags for the codes at a double-blind table, and says when that is done.
    helperId: text('helper_id').references(() => user.id),
    swappedAt: time('swapped_at'),
    createdAt: createdAt(),
    revealedAt: time('revealed_at'),
  },
  (t) => [
    check('cupping_session_status_check', sql`${t.status} in ('scoring', 'revealed')`),
    check('cupping_session_kind_check', sql`${t.kind} in ('blind', 'double', 'open')`),
    check(
      'cupping_session_helper_check',
      sql`(${t.kind} = 'double') = (${t.helperId} is not null) and ${t.helperId} is distinct from ${t.hostId}`,
    ),
    index('cupping_session_host_id_idx').on(t.hostId),
    index('cupping_session_helper_id_idx').on(t.helperId),
    index('cupping_session_created_idx').on(t.createdAt, t.id),
  ],
);

export const sessionCoffee = pgTable(
  'session_coffee',
  {
    id: text('id').primaryKey(),
    sessionId: text('session_id')
      .notNull()
      .references(() => cuppingSession.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    // Only at a double-blind table: what stands on the sample until the helper puts the code on.
    tag: text('tag'),
    // The order on the table. It is random, so it says nothing about the names.
    position: integer('position').notNull(),
    name: text('name').notNull(),
    origin: text('origin').notNull(),
    process: text('process').$type<Process>().notNull(),
    // The words above are a copy, so a lot can change without changing old results.
    lotId: text('lot_id').references(() => lot.id),
    // How the sample was roasted, when somebody wrote it down.
    roastId: text('roast_id').references(() => sampleRoast.id, { onDelete: 'set null' }),
    // When the water went into its bowls.
    pouredAt: time('poured_at'),
  },
  (t) => [
    index('session_coffee_roast_idx').on(t.roastId),
    index('session_coffee_lot_id_idx').on(t.lotId),
    uniqueIndex('session_coffee_code_idx').on(t.sessionId, t.code),
    uniqueIndex('session_coffee_position_idx').on(t.sessionId, t.position),
  ],
);

export const sessionCupper = pgTable(
  'session_cupper',
  {
    sessionId: text('session_id')
      .notNull()
      .references(() => cuppingSession.id, { onDelete: 'cascade' }),
    memberId: text('member_id')
      .notNull()
      .references(() => user.id),
    // The host keeps these scores out of every average, and says why. It can be undone.
    leftOutAt: time('left_out_at'),
    leftOutReason: text('left_out_reason'),
    leftOutBy: text('left_out_by').references(() => user.id, { onDelete: 'set null' }),
  },
  (t) => [
    primaryKey({ columns: [t.sessionId, t.memberId] }),
    index('session_cupper_member_id_idx').on(t.memberId),
    index('session_cupper_left_out_by_idx').on(t.leftOutBy),
    check(
      'session_cupper_left_out_check',
      sql`(${t.leftOutAt} is null) = (${t.leftOutReason} is null)`,
    ),
  ],
);

/** The link of a guest. Only its hash is kept, and a new link replaces the old one. */
export const guestLink = pgTable(
  'guest_link',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => user.id, { onDelete: 'cascade' }),
    sessionId: text('session_id')
      .notNull()
      .references(() => cuppingSession.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    createdAt: createdAt(),
  },
  (t) => [index('guest_link_session_idx').on(t.sessionId)],
);

/** A link for a buyer to the report of one coffee. */
export const reportLink = pgTable(
  'report_link',
  {
    coffeeId: text('coffee_id')
      .primaryKey()
      .references(() => sessionCoffee.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    madeBy: text('made_by')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
    expiresAt: time('expires_at').notNull(),
  },
  (t) => [index('report_link_by_idx').on(t.madeBy)],
);

export const scoreSheet = pgTable(
  'score_sheet',
  {
    id: text('id').primaryKey(),
    coffeeId: text('coffee_id')
      .notNull()
      .references(() => sessionCoffee.id, { onDelete: 'cascade' }),
    memberId: text('member_id')
      .notNull()
      .references(() => user.id),
    sheet: jsonb('sheet').$type<Sheet>().notNull(),
    notes: jsonb('notes').$type<string[]>().notNull(),
    // Never part of the score. Null when nobody wrote it down.
    description: jsonb('description').$type<Description>(),
    revision: integer('revision').notNull(),
    total: doublePrecision('total'),
    lockedAt: time('locked_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('score_sheet_coffee_member_idx').on(t.coffeeId, t.memberId),
    index('score_sheet_member_id_idx').on(t.memberId),
    // A locked sheet always has its score, and an open one never does.
    check('score_sheet_lock_check', sql`(${t.total} is null) = (${t.lockedAt} is null)`),
  ],
);

/**
 * A locked sheet that somebody wants to change, with its scores from before. The host
 * opens it, and nothing of this is ever deleted after that.
 */
export const correction = pgTable(
  'correction',
  {
    id: text('id').primaryKey(),
    sheetId: text('sheet_id')
      .notNull()
      .references(() => scoreSheet.id, { onDelete: 'cascade' }),
    reason: text('reason').notNull(),
    total: doublePrecision('total').notNull(),
    sheet: jsonb('sheet').$type<Sheet>().notNull(),
    notes: jsonb('notes').$type<string[]>().notNull(),
    description: jsonb('description').$type<Description>(),
    askedAt: time('asked_at').defaultNow().notNull(),
    openedAt: time('opened_at'),
    openedBy: text('opened_by').references(() => user.id, { onDelete: 'set null' }),
  },
  (t) => [
    index('correction_sheet_id_idx').on(t.sheetId),
    index('correction_opened_by_idx').on(t.openedBy),
    uniqueIndex('correction_waiting_idx').on(t.sheetId).where(sql`${t.openedAt} is null`),
  ],
);

/**
 * The forms that the lab made. Every version stays, because tables point at it, and a
 * form that is no longer wanted is only retired.
 */
export const labForm = pgTable(
  'lab_form',
  {
    id: text('id').notNull(),
    version: integer('version').notNull(),
    content: jsonb('content').$type<OwnFormContent>().notNull(),
    madeBy: text('made_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: time('created_at').defaultNow().notNull(),
    retiredAt: time('retired_at'),
  },
  (t) => [primaryKey({ columns: [t.id, t.version] }), index('lab_form_made_by_idx').on(t.madeBy)],
);
