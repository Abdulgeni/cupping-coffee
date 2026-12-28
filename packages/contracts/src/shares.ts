import { z } from 'zod';

/** How long a link for a buyer works. */
export const SHARE_DAYS = 90;

/** What the team sees about the link of one coffee. The link itself is never kept. */
export const ShareStateSchema = z.object({
  share: z
    .object({ madeBy: z.string(), madeAt: z.iso.datetime(), expiresAt: z.iso.datetime() })
    .nullable(),
  /** False when the scores of this form stay in the lab. */
  withScores: z.boolean(),
});
export type ShareState = z.infer<typeof ShareStateSchema>;

export const ShareLinkSchema = z.object({
  token: z.string(),
  link: z.url(),
  expiresAt: z.iso.datetime(),
});
export type ShareLink = z.infer<typeof ShareLinkSchema>;

export const ShareEntrySchema = z.object({ token: z.string().min(20).max(100) });
export type ShareEntry = z.infer<typeof ShareEntrySchema>;

/** Everything a buyer gets. It never names a cupper, a table or another coffee. */
export const SharedReportSchema = z.object({
  name: z.string(),
  /** Process and origin. */
  place: z.string(),
  facts: z.array(z.string()),
  code: z.string(),
  cuppers: z.int(),
  cups: z.object({ clean: z.int(), total: z.int() }),
  /** Ids of the flavors most of the panel found. */
  notes: z.array(z.string()),
  described: z.string(),
  scores: z
    .object({
      average: z.number(),
      profile: z.array(
        z.object({
          label: z.string(),
          value: z.number(),
          min: z.number(),
          max: z.number(),
          step: z.number(),
        }),
      ),
    })
    .nullable(),
  /** The sample, the green beans and how it was cupped, as in the PDF. */
  lines: z.array(z.string()),
  expiresAt: z.iso.datetime(),
});
export type SharedReport = z.infer<typeof SharedReportSchema>;
