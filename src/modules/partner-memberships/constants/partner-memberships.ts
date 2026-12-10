/** Contract values of the partner membership webhook and its stored states. @module partner-memberships-constants */

/** Lifecycle notices a partner may send. */
export type PartnerMembershipEventType =
  | "membership.activated"
  | "membership.renewed"
  | "membership.canceled"
  | "membership.revoked";

export const PARTNER_MEMBERSHIP_EVENT_TYPE = {
  activated: "membership.activated",
  renewed: "membership.renewed",
  canceled: "membership.canceled",
  revoked: "membership.revoked",
} as const satisfies Record<string, PartnerMembershipEventType>;

/** What TuTribu did with one delivered notice (stored in `partner_membership_events.outcome`). */
export type PartnerMembershipEventOutcome =
  | "applied"
  | "revoked"
  | "pending_account"
  | "stale"
  | "expired"
  | "blocked"
  | "tribe_unavailable";

export const PARTNER_MEMBERSHIP_EVENT_OUTCOME = {
  applied: "applied",
  revoked: "revoked",
  pendingAccount: "pending_account",
  stale: "stale",
  expired: "expired",
  blocked: "blocked",
  tribeUnavailable: "tribe_unavailable",
} as const satisfies Record<string, PartnerMembershipEventOutcome>;

/** Months covered by a notice that does not say until when the person paid. */
export const PARTNER_MEMBERSHIP_DEFAULT_PAID_MONTHS = 1;

/** Prefix of the grant source key; the membership id follows, then the event id. */
export const PARTNER_MEMBERSHIP_GRANT_SOURCE_PREFIX = "partner";
export const PARTNER_MEMBERSHIP_GRANT_SOURCE_SEPARATOR = ":";

/** `tribe_members.joined_via` of a person admitted by a partner notice. */
export const PARTNER_MEMBERSHIP_JOINED_VIA = "partner_subscription";

/** Standard Webhooks headers plus the partner selector. */
export const PARTNER_WEBHOOK_HEADER = {
  partner: "x-tutribu-partner",
  id: "webhook-id",
  timestamp: "webhook-timestamp",
  signature: "webhook-signature",
} as const;

/** Signing rules shared with partners (Standard Webhooks, symmetric v1). */
export const PARTNER_WEBHOOK_SIGNATURE = {
  version: "v1",
  versionSeparator: ",",
  signatureListSeparator: " ",
  secretPrefix: "whsec_",
  hmacAlgorithm: "sha256",
  digestEncoding: "base64",
  /** Older or newer deliveries are rejected, which bounds a replay window. */
  toleranceSeconds: 300,
} as const;

/** Largest body accepted before any parsing (bytes). */
export const PARTNER_WEBHOOK_MAX_BODY_BYTES = 65_536;

/** Server variable with the partner secrets: JSON `{ "<partner-slug>": ["whsec_..."] }`. */
export const PARTNER_WEBHOOK_SECRETS_ENV = "PARTNER_WEBHOOK_SECRETS";

/** Partner slugs (same rule as `membership_partners_slug_check`). */
export const PARTNER_SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,62}$/;

/** Length limits shared by the webhook contract and the SQL checks. */
export const PARTNER_MEMBERSHIP_LIMITS = {
  externalIdMaxLength: 200,
  webhookIdMaxLength: 200,
  emailMaxLength: 320,
} as const;

/** Grace days of a new partner: Mercado Pago's retry window for a rejected installment. */
export const PARTNER_DEFAULT_GRACE_DAYS = 10;
