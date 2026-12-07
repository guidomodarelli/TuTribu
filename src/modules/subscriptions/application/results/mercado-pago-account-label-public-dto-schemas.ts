import { z } from "zod";

const accountLabelSchema = z.object({
  accountLabel: z.string().trim().min(1),
  id: z.string().min(1),
});

/** Public confirmation consumed by the account alias editor. */
export const mercadoPagoAccountLabelResponseSchema = z.object({
  account: accountLabelSchema,
  message: z.string().trim().min(1),
});

/** Preserves the account fields already returned by the legacy HTTP route. */
export const mercadoPagoAccountLabelHttpResponseSchema = mercadoPagoAccountLabelResponseSchema.extend({
  account: accountLabelSchema.extend({
    providerAccountEmail: z.string().nullable(),
    providerAccountId: z.string().nullable(),
    status: z.string(),
  }),
});
