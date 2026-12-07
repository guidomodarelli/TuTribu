import { z } from "zod";

import { TRIBE_MEMBER_SUBSCRIPTION_STATUS } from "@/src/modules/subscriptions/constants/subscriptions";

/** Safe human-readable message of a subscription cancellation response. */
export const subscriptionCancellationMessageSchema = z.object({
  message: z.string().trim().min(1),
});

/** Confirms that the member's paid membership was canceled. */
export const memberSubscriptionCancellationResponseSchema = subscriptionCancellationMessageSchema.extend({
  status: z.literal(TRIBE_MEMBER_SUBSCRIPTION_STATUS.canceled),
});
