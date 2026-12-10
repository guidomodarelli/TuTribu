/** Pure rules for the period a partner notice pays for. @module partner-membership-period */
import { PARTNER_MEMBERSHIP_DEFAULT_PAID_MONTHS } from "@/src/modules/partner-memberships/constants/partner-memberships";

const MILLISECONDS_PER_DAY = 86_400_000;

/**
 * Resolves until when a notice pays: its explicit `access_until`, or one calendar month after it occurred.
 * @param occurredAt - When the partner says the event happened.
 * @param accessUntil - Explicit end of the paid period, when the partner sent one.
 * @returns End of the paid period (exclusive).
 */
export function resolvePaidUntil(occurredAt: Date, accessUntil: Date | null): Date {
  if (accessUntil) return accessUntil;
  const paidUntil = new Date(occurredAt);
  paidUntil.setUTCMonth(paidUntil.getUTCMonth() + PARTNER_MEMBERSHIP_DEFAULT_PAID_MONTHS);
  return paidUntil;
}

/**
 * Adds the partner's grace days to a paid period: access lasts while a payment retry may still succeed.
 * @param paidUntil - End of the paid period.
 * @param graceDays - The partner's configured grace.
 * @returns Instant when access ends (exclusive).
 */
export function resolveAccessEndsAt(paidUntil: Date, graceDays: number): Date {
  return new Date(paidUntil.getTime() + graceDays * MILLISECONDS_PER_DAY);
}

/**
 * Keeps the paid period monotonic: an older or shorter notice never shortens it.
 * @param current - Stored end of the paid period, if any.
 * @param incoming - End the new notice pays for.
 * @returns The later of both.
 */
export function extendPaidUntil(current: Date | null, incoming: Date): Date {
  return current && current.getTime() > incoming.getTime() ? current : incoming;
}
