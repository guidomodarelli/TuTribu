import { z } from "zod";

/** Identifies the existing price to mark as current. */
export const selectCurrentSubscriptionPriceInputSchema = z.object({
  priceId: z.uuid(),
  tribeSlug: z.string().trim().min(1),
});
