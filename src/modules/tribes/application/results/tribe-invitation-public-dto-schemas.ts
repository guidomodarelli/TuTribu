import { z } from "zod";

import {
  TRIBE_SUBSCRIPTION_PRICE_STATUS,
  TRIBE_SUBSCRIPTION_TRIAL_FREQUENCY_TYPE,
} from "@/src/modules/subscriptions/constants/subscriptions";
import {
  TRIBE_INVITATION_STATUS,
  TRIBE_INVITATION_SUBSCRIPTION_ASSOCIATION_TYPE,
} from "@/src/modules/tribes/constants/tribe-invitations";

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
  status: z.enum([
    TRIBE_SUBSCRIPTION_PRICE_STATUS.active,
    TRIBE_SUBSCRIPTION_PRICE_STATUS.canceled,
    TRIBE_SUBSCRIPTION_PRICE_STATUS.deleted,
  ]),
  trial: z.object({
    frequency: z.number(),
    frequencyType: z.enum(TRIBE_SUBSCRIPTION_TRIAL_FREQUENCY_TYPE),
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

/** Positive revocation confirmation consumed before removing the link from the list. */
export const tribeInvitationRevocationResponseSchema = z.object({
  message: z.string().min(1),
  status: z.literal(TRIBE_INVITATION_STATUS.revoked),
});

/** The saved invitation row returned after editing its plan or referral metadata. */
export const tribeInvitationEditResponseSchema = tribeInvitationCreationResponseSchema.omit({
  invitationUrl: true,
});
