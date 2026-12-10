/** Reads the partner webhook secrets from server configuration. @module partner-webhook-secrets */
import "server-only";
import { z } from "zod";
import {
  PARTNER_SLUG_PATTERN,
  PARTNER_WEBHOOK_SECRETS_ENV,
  PARTNER_WEBHOOK_SIGNATURE,
} from "@/src/modules/partner-memberships/constants/partner-memberships";
import {
  PARTNER_MEMBERSHIP_ERROR_CODE,
  PartnerMembershipError,
} from "@/src/modules/partner-memberships/domain/errors/partner-membership-error";

/** Minimum decoded key length (bytes): Standard Webhooks secrets are 24 to 64 random bytes. */
const MINIMUM_SECRET_BYTES = 24;

const SECRET_PATTERN = new RegExp(`^${PARTNER_WEBHOOK_SIGNATURE.secretPrefix}[A-Za-z0-9+/]+={0,2}$`);

/** `{ "<slug>": ["whsec_..."] }`; several secrets per partner allow a rotation without downtime. */
const partnerWebhookSecretsSchema = z.record(
  z.string().regex(PARTNER_SLUG_PATTERN),
  z.array(z.string().regex(SECRET_PATTERN)).min(1)
);

/** Decoded keys of each partner, keyed by slug. */
export type PartnerWebhookSecrets = ReadonlyMap<string, readonly Buffer[]>;

/**
 * Parses and decodes the partner secrets. An absent variable means no partner is configured (the webhook answers 401).
 * @param environment - Server environment.
 * @returns Decoded keys per partner slug.
 * @throws {PartnerMembershipError} `invalid_configuration` when the value is not the expected JSON or a key is too short.
 */
export function readPartnerWebhookSecrets(environment: Readonly<Record<string, string | undefined>> = process.env): PartnerWebhookSecrets {
  const raw = environment[PARTNER_WEBHOOK_SECRETS_ENV]?.trim();
  if (!raw) return new Map();
  try {
    const parsed = partnerWebhookSecretsSchema.parse(JSON.parse(raw));
    return new Map(Object.entries(parsed).map(([slug, secrets]) => [slug, secrets.map((secret) => {
      const key = Buffer.from(secret.slice(PARTNER_WEBHOOK_SIGNATURE.secretPrefix.length), PARTNER_WEBHOOK_SIGNATURE.digestEncoding);
      if (key.length < MINIMUM_SECRET_BYTES) throw new RangeError("partner webhook secret is too short");
      return key;
    })]));
  } catch (error) {
    throw new PartnerMembershipError(PARTNER_MEMBERSHIP_ERROR_CODE.invalidConfiguration, "readPartnerWebhookSecrets", { cause: error });
  }
}
