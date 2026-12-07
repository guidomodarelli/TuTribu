import { z } from "zod";

import { subscriptionPriceSaveResponseSchema } from "./subscription-price-mutation-public-dto-schemas";

const verifiedCountSchema = z.int().nonnegative();
const priceSchema = subscriptionPriceSaveResponseSchema.shape.price;
const messageSchema = subscriptionPriceSaveResponseSchema.shape.message;

/** The confirmed catalog returned by the automatic Mercado Pago verification. */
export const providerPlansVerificationResponseSchema = z.object({
  canceledPriceIds: z.array(z.string().min(1)),
  freeJoinIsCurrent: z.boolean().optional(),
  message: messageSchema,
  prices: z.array(priceSchema),
  verifiedCount: verifiedCountSchema,
});

/** The confirmed price returned by a check of one provider plan. */
export const providerPlanVerificationResponseSchema = z.object({
  freeJoinIsCurrent: z.boolean().optional(),
  message: messageSchema,
  price: priceSchema,
  providerActiveSubscribersCount: verifiedCountSchema.optional(),
  verifiedCount: verifiedCountSchema.optional(),
});

/** Subscriber reconciliation also confirms the current provider count. */
export const providerSubscribersVerificationResponseSchema = providerPlanVerificationResponseSchema.extend({
  providerActiveSubscribersCount: verifiedCountSchema,
  verifiedCount: verifiedCountSchema,
});

/** The confirmed diagnostic snapshot and the number of records verified. */
export const subscriberDiagnosticsReconciliationResponseSchema = z.object({
  diagnostics: z.object({
    lastReconciledAt: z.string().optional(),
    localActiveSubscribersCount: verifiedCountSchema,
    mercadoPagoAuthorizedSubscribersCount: verifiedCountSchema,
    mercadoPagoCanceledOrMissingSubscribersCount: verifiedCountSchema,
    mercadoPagoPausedSubscribersCount: verifiedCountSchema,
    mercadoPagoPendingSubscribersCount: verifiedCountSchema,
  }),
  message: messageSchema,
  verifiedCount: verifiedCountSchema,
});

export type ProviderPlansVerificationResponse = z.infer<typeof providerPlansVerificationResponseSchema>;
export type ProviderPlanVerificationResponse = z.infer<typeof providerPlanVerificationResponseSchema>;
