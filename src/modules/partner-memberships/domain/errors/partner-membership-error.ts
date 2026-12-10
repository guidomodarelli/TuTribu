/** Typed failures of the partner membership flow; the real cause stays server-side. @module partner-membership-error */

/** Closed reason of a failed partner membership operation. */
export type PartnerMembershipErrorCode =
  | "invalid_configuration"
  | "persistence_failed";

export const PARTNER_MEMBERSHIP_ERROR_CODE = {
  invalidConfiguration: "invalid_configuration",
  persistenceFailed: "persistence_failed",
} as const satisfies Record<string, PartnerMembershipErrorCode>;

/** Wraps configuration reads and SQL failures of the partner flow with a closed `code`. */
export class PartnerMembershipError extends Error {
  /** @param code - Closed failure reason. @param operation - Failing operation name. @param options - Original error. */
  constructor(readonly code: PartnerMembershipErrorCode, operation: string, options?: ErrorOptions) {
    super(`PartnerMemberships:${operation} failed: ${code}`, options);
    this.name = "PartnerMembershipError";
  }
}
