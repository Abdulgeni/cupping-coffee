import { z } from 'zod';

/** What people send to and get from the API about accounts and the lab team. */

export const RoleSchema = z.enum(['admin', 'judge', 'cupper']);
export const EmailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));
export const NameSchema = z.string().trim().min(1).max(80);
export const PasswordSchema = z.string().min(10).max(128);

export const MemberSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: RoleSchema,
});

export const LoginOptionsSchema = z.object({
  google: z.boolean(),
  /** Public, and needed by the phone app to ask Google who somebody is. */
  googleClientId: z.string().nullable(),
});

export const NewInviteSchema = z.strictObject({ email: EmailSchema, role: RoleSchema });

export const InviteSchema = z.object({
  id: z.string(),
  email: z.string(),
  role: RoleSchema,
  expiresAt: z.iso.datetime(),
});

/** The secret token is shown once, when the invite is made. Only its hash is stored. */
export const CreatedInviteSchema = InviteSchema.extend({ token: z.string() });

const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const InviteTokenSchema = z.strictObject({ token });
export const AcceptInviteSchema = z.strictObject({
  token,
  name: NameSchema,
  password: PasswordSchema,
});

export const PageQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().max(200).optional(),
});

export const pageOf = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item), nextCursor: z.string().nullable() });
export const MemberPageSchema = pageOf(MemberSchema);
export const InvitePageSchema = pageOf(InviteSchema);

export type Role = z.infer<typeof RoleSchema>;
export type Member = z.infer<typeof MemberSchema>;
export type LoginOptions = z.infer<typeof LoginOptionsSchema>;
export type NewInvite = z.infer<typeof NewInviteSchema>;
export type Invite = z.infer<typeof InviteSchema>;
export type CreatedInvite = z.infer<typeof CreatedInviteSchema>;
export type InviteToken = z.infer<typeof InviteTokenSchema>;
export type AcceptInvite = z.infer<typeof AcceptInviteSchema>;
export type PageQuery = z.infer<typeof PageQuerySchema>;
export type MemberPage = z.infer<typeof MemberPageSchema>;
export type InvitePage = z.infer<typeof InvitePageSchema>;
