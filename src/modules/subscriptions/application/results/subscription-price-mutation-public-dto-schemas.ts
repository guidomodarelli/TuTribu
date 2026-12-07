import { z } from "zod";

import {
  TRIBE_SUBSCRIPTION_CURRENCY,
  TRIBE_SUBSCRIPTION_FREQUENCY,
  TRIBE_SUBSCRIPTION_PRICE_STATUS,
  TRIBE_SUBSCRIPTION_PRODUCT_KEY,
  TRIBE_SUBSCRIPTION_TRIAL_FREQUENCY_TYPE,
} from "@/src/modules/subscriptions/constants/subscriptions";
import type { TribeSubscriptionPriceResult } from "./tribe-subscription-price-result";

const subscriptionPriceSchema = z.object({
  activeSubscribersCount: z.int().nonnegative(),
  amountCents: z.int().nonnegative(),
  createdAt: z.iso.datetime({ offset: true }),
  currency: z.enum(TRIBE_SUBSCRIPTION_CURRENCY),
  frequency: z.enum(TRIBE_SUBSCRIPTION_FREQUENCY),
  id: z.string().min(1),
  isCurrent: z.boolean(),
  mercadoPagoAccountEmail: z.string().nullable().optional(),
  mercadoPagoAccountLabel: z.string().nullable().optional(),
  name: z.string().min(1),
  paymentIntegrationId: z.string().nullable().optional(),
  productKey: z.enum(TRIBE_SUBSCRIPTION_PRODUCT_KEY).optional(),
  providerAccountId: z.string().nullable().optional(),
  status: z.enum([
    TRIBE_SUBSCRIPTION_PRICE_STATUS.active,
    TRIBE_SUBSCRIPTION_PRICE_STATUS.canceled,
    TRIBE_SUBSCRIPTION_PRICE_STATUS.deleted,
    TRIBE_SUBSCRIPTION_PRICE_STATUS.paused,
  ]),
  trial: z.object({
    frequency: z.number(),
    frequencyType: z.enum(TRIBE_SUBSCRIPTION_TRIAL_FREQUENCY_TYPE),
  }).nullable(),
}) satisfies z.ZodType<TribeSubscriptionPriceResult>;

/** Confirms the saved price before Precios discards either form's draft. */
export const subscriptionPriceSaveResponseSchema = z.object({
  message: z.string().trim().min(1),
  price: subscriptionPriceSchema,
});


/** Confirms that the requested price was removed from the catalog. */
export const subscriptionPriceDeletionResponseSchema = z.object({
  deletedPriceId: z.string().min(1),
  message: z.string().trim().min(1),
});

/** Ordinary deletion may first confirm provider cancellation for a still-active price. */
export const subscriptionPriceDeleteOutcomeSchema = z.union([
  subscriptionPriceDeletionResponseSchema,
  subscriptionPriceSaveResponseSchema.extend({
    price: subscriptionPriceSchema.extend({ status: z.literal(TRIBE_SUBSCRIPTION_PRICE_STATUS.canceled) }),
  }),
]);
