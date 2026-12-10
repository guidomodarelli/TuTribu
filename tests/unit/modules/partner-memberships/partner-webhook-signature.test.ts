// @vitest-environment node
/** Covers Standard Webhooks signature checks and the partner secrets configuration. @module partner-webhook-signature-tests */
import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { readPartnerWebhookSecrets } from "@/src/modules/partner-memberships/infrastructure/config/partner-webhook-secrets";
import { signPartnerWebhook, verifyPartnerWebhookSignature } from "@/src/modules/partner-memberships/infrastructure/webhooks/partner-webhook-signature";
import { PartnerMembershipError } from "@/src/modules/partner-memberships/domain/errors/partner-membership-error";

const secret = `whsec_${randomBytes(32).toString("base64")}`;
const otherSecret = `whsec_${randomBytes(32).toString("base64")}`;
const now = new Date("2026-12-10T12:00:00Z");
const timestamp = String(now.getTime() / 1000);
const body = JSON.stringify({ type: "membership.activated" });
const keysOf = (...secrets: string[]) => readPartnerWebhookSecrets({ PARTNER_WEBHOOK_SECRETS: JSON.stringify({ acme: secrets }) }).get("acme") ?? [];

describe("partner webhook signature", () => {
  it("should accept a fresh delivery signed with one of the partner's secrets", () => {
    const signatureHeader = `v1,invalid ${signPartnerWebhook({ secret, webhookId: "msg_1", timestamp, body })}`;
    expect(verifyPartnerWebhookSignature({ body, webhookId: "msg_1", timestamp, signatureHeader, secrets: keysOf(otherSecret, secret), now })).toBe("valid");
  });

  it("should reject another body, id or secret with the same signature", () => {
    const signatureHeader = signPartnerWebhook({ secret, webhookId: "msg_1", timestamp, body });
    const verify = (input: { body?: string; webhookId?: string; secrets?: readonly Buffer[] }) => verifyPartnerWebhookSignature({
      body: input.body ?? body, webhookId: input.webhookId ?? "msg_1", timestamp, signatureHeader, secrets: input.secrets ?? keysOf(secret), now,
    });
    expect(verify({ body: body.replace("activated", "renewed") })).toBe("invalid_signature");
    expect(verify({ webhookId: "msg_2" })).toBe("invalid_signature");
    expect(verify({ secrets: keysOf(otherSecret) })).toBe("invalid_signature");
  });

  it("should reject a delivery outside the five minute window", () => {
    const oldTimestamp = String(now.getTime() / 1000 - 301);
    const signatureHeader = signPartnerWebhook({ secret, webhookId: "msg_1", timestamp: oldTimestamp, body });
    expect(verifyPartnerWebhookSignature({ body, webhookId: "msg_1", timestamp: oldTimestamp, signatureHeader, secrets: keysOf(secret), now })).toBe("stale_timestamp");
  });
});

describe("partner webhook secrets", () => {
  it("should configure no partner when the variable is absent", () => {
    expect(readPartnerWebhookSecrets({}).size).toBe(0);
  });

  it("should fail with a typed configuration error on a malformed value or a short key", () => {
    expect(() => readPartnerWebhookSecrets({ PARTNER_WEBHOOK_SECRETS: "{no-json" })).toThrow(PartnerMembershipError);
    expect(() => readPartnerWebhookSecrets({ PARTNER_WEBHOOK_SECRETS: JSON.stringify({ acme: ["whsec_c2hvcnQ="] }) })).toThrow(expect.objectContaining({ code: "invalid_configuration" }));
  });
});
