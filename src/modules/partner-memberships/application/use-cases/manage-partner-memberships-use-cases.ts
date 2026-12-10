/** Application use cases of partner memberships. @module manage-partner-memberships-use-cases */
import {
  PARTNER_MEMBERSHIP_EVENT_TYPE,
  type PartnerMembershipEventType,
} from "@/src/modules/partner-memberships/constants/partner-memberships";
import type {
  PartnerMembershipRepository,
  RecordPartnerMembershipEventResult,
} from "@/src/modules/partner-memberships/domain/repositories/partner-membership-repository";
import { resolvePaidUntil } from "@/src/modules/partner-memberships/domain/services/partner-membership-period";

/** A signed notice after its signature and shape were verified at the boundary. */
export type ProcessPartnerMembershipEventCommand = {
  partnerSlug: string;
  webhookId: string;
  type: PartnerMembershipEventType;
  occurredAt: Date;
  accessUntil: Date | null;
  externalId: string;
  email: string;
};

type PartnerMembershipDependencies = { partnerMembershipRepository: PartnerMembershipRepository };

/** Notices that prove a payment: without `access_until` they pay one month. */
const PAYING_EVENT_TYPES: ReadonlySet<PartnerMembershipEventType> = new Set([
  PARTNER_MEMBERSHIP_EVENT_TYPE.activated,
  PARTNER_MEMBERSHIP_EVENT_TYPE.renewed,
]);

/**
 * @param command - Validated notice.
 * @returns End of the paid period it proves: a payment pays until `access_until` or one month; a cancellation only
 * proves its explicit `access_until`; a revocation proves none.
 */
function resolveNoticePaidUntil(command: ProcessPartnerMembershipEventCommand): Date | null {
  if (PAYING_EVENT_TYPES.has(command.type)) return resolvePaidUntil(command.occurredAt, command.accessUntil);
  if (command.type === PARTNER_MEMBERSHIP_EVENT_TYPE.canceled) return command.accessUntil;
  return null;
}

/**
 * Stores and applies one partner notice. Activations and renewals pay until `access_until` or one month after
 * they occurred; a cancellation keeps the paid period (or extends it to its `access_until`); a revocation ends it.
 * @param dependencies - Partner membership store.
 * @returns Use case returning whether the notice was new and what it did.
 */
export function processPartnerMembershipEvent({ partnerMembershipRepository }: PartnerMembershipDependencies) {
  return (command: ProcessPartnerMembershipEventCommand): Promise<RecordPartnerMembershipEventResult> => {
    const paidUntil = resolveNoticePaidUntil(command);
    return partnerMembershipRepository.recordEvent({
      partnerSlug: command.partnerSlug,
      webhookId: command.webhookId,
      type: command.type,
      occurredAt: command.occurredAt,
      paidUntil,
      externalId: command.externalId,
      email: command.email.trim().toLowerCase(),
    });
  };
}

/**
 * Claims the pending partner subscriptions of an account that just signed in.
 * @param dependencies - Partner membership store.
 * @returns Use case returning how many were claimed.
 */
export function claimPendingPartnerMemberships({ partnerMembershipRepository }: PartnerMembershipDependencies) {
  return (userId: string): Promise<number> => partnerMembershipRepository.claimPendingForUser(userId);
}
