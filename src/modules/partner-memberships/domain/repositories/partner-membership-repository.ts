/** Port of the partner membership store, owned by the domain. @module partner-membership-repository */
import type {
  PartnerMembershipEventOutcome,
  PartnerMembershipEventType,
} from "@/src/modules/partner-memberships/constants/partner-memberships";

/** A verified, validated notice ready to be stored and applied. */
export type RecordPartnerMembershipEventCommand = {
  partnerSlug: string;
  webhookId: string;
  type: PartnerMembershipEventType;
  occurredAt: Date;
  /** End of the paid period this notice proves (resolved default included); null when it proves none. */
  paidUntil: Date | null;
  externalId: string;
  /** Already trimmed and lowercased. */
  email: string;
};

export type RecordPartnerMembershipEventResult =
  | { status: "unknown_partner" }
  | { status: "duplicate" }
  | { status: "recorded"; outcome: PartnerMembershipEventOutcome };

export interface PartnerMembershipRepository {
  /**
   * Stores the notice once per (partner, webhook id) and applies it in the same transaction.
   * @param command - Verified notice.
   * @returns Whether it was new, and what it did.
   */
  recordEvent(command: RecordPartnerMembershipEventCommand): Promise<RecordPartnerMembershipEventResult>;
  /**
   * Links pending partner subscribers whose email matches the account's verified email and applies their access.
   * @param userId - Account that just signed in or signed up.
   * @returns How many pending subscriptions were claimed.
   */
  claimPendingForUser(userId: string): Promise<number>;
}
