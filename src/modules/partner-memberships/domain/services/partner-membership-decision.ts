/** Pure state transition of a partner subscriber when one notice arrives. @module partner-membership-decision */
import {
  PARTNER_MEMBERSHIP_EVENT_TYPE,
  type PartnerMembershipEventType,
} from "@/src/modules/partner-memberships/constants/partner-memberships";
import { extendPaidUntil } from "./partner-membership-period";

/** Stored facts of one partner subscriber; null fields mean "never happened". */
export type PartnerMembershipState = {
  paidUntil: Date | null;
  canceledAt: Date | null;
  revokedAt: Date | null;
  lastEventAt: Date | null;
};

/** A validated notice: `paidUntil` is already resolved for activations and renewals. */
export type PartnerMembershipNotice = {
  type: PartnerMembershipEventType;
  occurredAt: Date;
  /** Explicit or default end of the paid period; null only for a cancellation or revocation without date. */
  paidUntil: Date | null;
};

/** What the notice changes: the next state and the effect on access. */
export type PartnerMembershipDecision =
  | { effect: "stale"; next: PartnerMembershipState }
  | { effect: "revoke"; next: PartnerMembershipState }
  | { effect: "grant"; next: PartnerMembershipState };

/**
 * @param current - Stored state.
 * @param notice - Notice being applied.
 * @returns Whether the notice is older than the last one applied.
 */
function isOlderThanLast(current: PartnerMembershipState, notice: PartnerMembershipNotice): boolean {
  return current.lastEventAt !== null && notice.occurredAt.getTime() < current.lastEventAt.getTime();
}

/**
 * @param current - Stored state.
 * @param notice - Notice being applied.
 * @returns The later of both instants, so the newest notice stays the reference.
 */
function nextLastEventAt(current: PartnerMembershipState, notice: PartnerMembershipNotice): Date {
  return isOlderThanLast(current, notice) && current.lastEventAt ? current.lastEventAt : notice.occurredAt;
}

/** A revocation ends access now unless a newer notice already arrived. */
function decideRevocation(current: PartnerMembershipState, notice: PartnerMembershipNotice): PartnerMembershipDecision {
  if (isOlderThanLast(current, notice)) return { effect: "stale", next: current };
  return { effect: "revoke", next: { ...current, revokedAt: notice.occurredAt, lastEventAt: notice.occurredAt } };
}

/** A cancellation keeps the paid period (or extends it to its explicit date) and never reopens a revocation. */
function decideCancellation(current: PartnerMembershipState, notice: PartnerMembershipNotice): PartnerMembershipDecision {
  if (isOlderThanLast(current, notice)) return { effect: "stale", next: current };
  const paidUntil = notice.paidUntil ? extendPaidUntil(current.paidUntil, notice.paidUntil) : current.paidUntil;
  const next = { ...current, paidUntil, canceledAt: notice.occurredAt, lastEventAt: notice.occurredAt };
  return current.revokedAt ? { effect: "stale", next } : { effect: "grant", next };
}

/** A payment extends the period; it reopens a revocation or cancellation only when it is newer than them. */
function decidePayment(current: PartnerMembershipState, notice: PartnerMembershipNotice): PartnerMembershipDecision {
  const occurred = notice.occurredAt.getTime();
  if (current.revokedAt && occurred <= current.revokedAt.getTime()) return { effect: "stale", next: current };
  const paidUntil = notice.paidUntil ? extendPaidUntil(current.paidUntil, notice.paidUntil) : current.paidUntil;
  const canceledAt = current.canceledAt && occurred > current.canceledAt.getTime() ? null : current.canceledAt;
  return { effect: "grant", next: { paidUntil, canceledAt, revokedAt: null, lastEventAt: nextLastEventAt(current, notice) } };
}

/**
 * Applies one notice to a subscriber. The paid period only moves forward, a notice older than the last one can
 * neither cancel nor revoke, and an activation older than a revocation cannot undo it.
 * @param current - Stored state, or every field null for a new subscriber.
 * @param notice - Validated notice.
 * @returns The next state plus whether access must be granted, revoked or left alone.
 */
export function decidePartnerMembershipChange(current: PartnerMembershipState, notice: PartnerMembershipNotice): PartnerMembershipDecision {
  if (notice.type === PARTNER_MEMBERSHIP_EVENT_TYPE.revoked) return decideRevocation(current, notice);
  if (notice.type === PARTNER_MEMBERSHIP_EVENT_TYPE.canceled) return decideCancellation(current, notice);
  return decidePayment(current, notice);
}
