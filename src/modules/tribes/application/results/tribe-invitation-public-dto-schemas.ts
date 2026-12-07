import { z } from "zod";

import { TRIBE_INVITATION_SUBSCRIPTION_ASSOCIATION_TYPE } from "@/src/modules/tribes/constants/tribe-invitations";

import type { TribeInvitationListItemResult } from "./tribe-invitation-result";

const publicUrlSchema = z.url({ protocol: /^https?$/ });
const invitationPlanSchema = z.object({
  amountCents: z.int().nonnegative(),
  currency: z.string(),
  frequency: z.string(),
  id: z.string().min(1),
  mercadoPagoAccountEmail: z.string().nullable(),
  mercadoPagoAccountLabel: z.string().nullable(),
  name: z.string(),
  status: z.enum(["active", "canceled", "deleted"]),
  trial: z.object({
    frequency: z.number(),
    frequencyType: z.enum(["days", "months"]),
  }).nullable(),
});

const invitationSchema = z.object({
  campaignName: z.string().nullable(),
  channel: z.string().nullable(),
  createdAt: z.iso.datetime({ offset: true }),
  createdByName: z.string().nullable(),
  id: z.string().min(1),
  invitationUrl: publicUrlSchema.nullable(),
  referrerHandle: z.string().nullable(),
  subscriptionAssociation: z.discriminatedUnion("type", [
    z.object({ type: z.literal(TRIBE_INVITATION_SUBSCRIPTION_ASSOCIATION_TYPE.current) }),
    z.object({ type: z.literal(TRIBE_INVITATION_SUBSCRIPTION_ASSOCIATION_TYPE.free) }),
    z.object({ type: z.literal(TRIBE_INVITATION_SUBSCRIPTION_ASSOCIATION_TYPE.specific), plan: invitationPlanSchema.nullable(), priceId: z.uuid() }),
  ]),
}) satisfies z.ZodType<TribeInvitationListItemResult>;

/** Public confirmation of a newly created invitation and its shareable link. */
export const tribeInvitationCreationResponseSchema = z.object({
  invitation: invitationSchema,
  invitationUrl: publicUrlSchema,
  message: z.string().min(1),
});
