/** Verifies Standard Webhooks (v1, HMAC-SHA256) signatures of partner deliveries. @module partner-webhook-signature */
import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { PARTNER_WEBHOOK_SIGNATURE } from "@/src/modules/partner-memberships/constants/partner-memberships";

const MILLISECONDS_PER_SECOND = 1000;
const UNIX_SECONDS_PATTERN = /^\d{1,12}$/;

/** Result of a verification; only `valid` lets the body be parsed. */
export type PartnerWebhookSignatureVerification = "valid" | "invalid_signature" | "stale_timestamp";

/**
 * Checks that the delivery is recent and that one of its signatures was made with one of the partner's secrets
 * over `id.timestamp.body`. Any other body, id or timestamp produces another signature; comparisons take
 * constant time.
 * @param input - Raw body exactly as received, the three Standard Webhooks headers, the partner's decoded secrets and the clock.
 * @returns Whether the delivery is authentic and fresh.
 */
export function verifyPartnerWebhookSignature(input: {
  body: string;
  webhookId: string;
  timestamp: string;
  signatureHeader: string;
  secrets: readonly Buffer[];
  now: Date;
}): PartnerWebhookSignatureVerification {
  if (!UNIX_SECONDS_PATTERN.test(input.timestamp)) return "invalid_signature";
  const ageSeconds = Math.abs(input.now.getTime() / MILLISECONDS_PER_SECOND - Number(input.timestamp));
  if (ageSeconds > PARTNER_WEBHOOK_SIGNATURE.toleranceSeconds) return "stale_timestamp";

  const signedContent = `${input.webhookId}.${input.timestamp}.${input.body}`;
  const received = input.signatureHeader
    .split(PARTNER_WEBHOOK_SIGNATURE.signatureListSeparator)
    .map((entry) => entry.split(PARTNER_WEBHOOK_SIGNATURE.versionSeparator))
    .flatMap(([version, signature]) => version === PARTNER_WEBHOOK_SIGNATURE.version && signature
      ? [Buffer.from(signature, PARTNER_WEBHOOK_SIGNATURE.digestEncoding)]
      : []);

  for (const secret of input.secrets) {
    const expected = createHmac(PARTNER_WEBHOOK_SIGNATURE.hmacAlgorithm, secret).update(signedContent).digest();
    if (received.some((signature) => signature.length === expected.length && timingSafeEqual(signature, expected))) return "valid";
  }
  return "invalid_signature";
}

/**
 * Signs a delivery the way a partner must, for tests and partner tooling.
 * @param input - Secret (with `whsec_` prefix), webhook id, unix timestamp in seconds and raw body.
 * @returns The `webhook-signature` header value.
 */
export function signPartnerWebhook(input: { secret: string; webhookId: string; timestamp: string; body: string }): string {
  const key = Buffer.from(input.secret.slice(PARTNER_WEBHOOK_SIGNATURE.secretPrefix.length), PARTNER_WEBHOOK_SIGNATURE.digestEncoding);
  const digest = createHmac(PARTNER_WEBHOOK_SIGNATURE.hmacAlgorithm, key)
    .update(`${input.webhookId}.${input.timestamp}.${input.body}`)
    .digest(PARTNER_WEBHOOK_SIGNATURE.digestEncoding);
  return `${PARTNER_WEBHOOK_SIGNATURE.version}${PARTNER_WEBHOOK_SIGNATURE.versionSeparator}${digest}`;
}
