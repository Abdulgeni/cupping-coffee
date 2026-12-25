import { z } from 'zod';

/** How near each cupper is to the others who scored the same coffees. */

/** Fewer shared coffees than this would say more about luck than about the cupper. */
export const MIN_SHARED_COFFEES = 5;

export const AgreementSchema = z.object({
  /** Points mean something else on each form, so the forms are never mixed. */
  forms: z.array(
    z.object({
      protocolId: z.string(),
      name: z.string(),
      cuppers: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
          /** Coffees that this cupper and at least one other person scored blind. */
          coffees: z.number().int(),
          /** Points above (+) or below (-) the others, on average. Null: not enough coffees. */
          lean: z.number().nullable(),
          /** Points away from the others, in either direction, on average. */
          distance: z.number().nullable(),
        }),
      ),
    }),
  ),
});

export type Agreement = z.infer<typeof AgreementSchema>;
export type CupperAgreement = Agreement['forms'][number]['cuppers'][number];
