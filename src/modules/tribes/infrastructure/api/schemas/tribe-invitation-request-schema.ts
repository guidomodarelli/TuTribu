import { z } from "zod";

import { TRIBE_INVITATION_SUBSCRIPTION_ASSOCIATION_TYPE as ASSOCIATION_TYPE } from "@/src/modules/tribes/constants/tribe-invitations";

/** Input for creating a link. The plan is required and the referral fields are optional. */
export const createTribeInvitationInputSchema = z.object({
  tribeSlug: z.string().trim().min(1),
  subscriptionAssociation: z.discriminatedUnion("type", [
    z.object({ type: z.literal(ASSOCIATION_TYPE.current) }),
    z.object({ type: z.literal(ASSOCIATION_TYPE.free) }),
    z.object({ type: z.literal(ASSOCIATION_TYPE.specific), priceId: z.uuid() }),
  ]),
  campaignName: z.string().nullable().optional(),
  channel: z.string().nullable().optional(),
  referrerHandle: z.string().nullable().optional(),
});

/** Identifies the existing invitation to revoke. */
export const revokeTribeInvitationInputSchema = createTribeInvitationInputSchema
  .pick({ tribeSlug: true })
  .extend({ invitationId: z.uuid() });

/** Edits the price associated with an existing link. */
export const editTribeInvitationPlanInputSchema = revokeTribeInvitationInputSchema.extend({
  subscriptionAssociation: createTribeInvitationInputSchema.shape.subscriptionAssociation,
});

/** Sends the complete referral draft so omitted fields cannot clear saved values. */
export const editTribeInvitationReferralInputSchema = revokeTribeInvitationInputSchema.extend({
  campaignName: z.string().nullable(),
  channel: z.string().nullable(),
  referrerHandle: z.string().nullable(),
});
