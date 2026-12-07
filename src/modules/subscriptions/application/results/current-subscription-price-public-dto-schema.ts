import { z } from "zod";

import { TRIBE_SUBSCRIPTION_PRODUCT_KEY } from "@/src/modules/subscriptions/constants/subscriptions";

/** Confirms the selected price and the product whose current option changed. */
export const currentSubscriptionPriceResponseSchema = z.object({
  message: z.string().trim().min(1),
  price: z.object({
    id: z.uuid(),
    isCurrent: z.literal(true),
    productKey: z.enum(TRIBE_SUBSCRIPTION_PRODUCT_KEY),
  }),
});
