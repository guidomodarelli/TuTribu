/** Own input and public DTO schemas of the partner membership webhook. @module partner-membership-webhook-schemas */
import { z } from "zod";
import { PARTNER_MEMBERSHIP_EVENT_OUTCOME, PARTNER_MEMBERSHIP_EVENT_TYPE, PARTNER_MEMBERSHIP_LIMITS, PARTNER_SLUG_PATTERN } from "@/src/modules/partner-memberships/constants/partner-memberships";

const instantSchema = z.iso.datetime({ offset: true });

/** Body a partner sends; unknown fields (for example `membership.plan` or `room`) are ignored. */
export const partnerMembershipWebhookBodySchema = z.object({
  type: z.enum(PARTNER_MEMBERSHIP_EVENT_TYPE),
  occurred_at: instantSchema,
  user: z.object({
    external_id: z.string().trim().min(1).max(PARTNER_MEMBERSHIP_LIMITS.externalIdMaxLength),
    email: z.email().max(PARTNER_MEMBERSHIP_LIMITS.emailMaxLength),
  }),
  membership: z.object({
    access_until: instantSchema.nullish(),
  }).optional(),
});

/** Selector header: the partner slug. */
export const partnerSlugSchema = z.string().trim().toLowerCase().regex(PARTNER_SLUG_PATTERN);
/** Standard Webhooks message id (`msg_...` or any partner id). */
export const partnerWebhookIdSchema = z.string().trim().min(1).max(PARTNER_MEMBERSHIP_LIMITS.webhookIdMaxLength);

/** 200 answer, also for an already processed delivery. */
export const partnerMembershipWebhookSuccessSchema = z.object({
  received: z.literal(true),
  duplicate: z.boolean(),
  outcome: z.enum(PARTNER_MEMBERSHIP_EVENT_OUTCOME).nullable(),
});

/** Safe error answer. */
export const partnerMembershipWebhookErrorSchema = z.object({
  code: z.string(),
  message: z.string(),
  requestId: z.string(),
});
