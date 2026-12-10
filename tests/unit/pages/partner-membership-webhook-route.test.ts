/** @vitest-environment node */
/** Exercises the partner webhook adapter with native requests, real signatures and an own application port. @module partner-membership-webhook-route-tests */
import { randomBytes } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { createPartnerMembershipWebhookRouteHandler, type PartnerMembershipWebhookDependencies } from "@/src/modules/partner-memberships/infrastructure/api/partner-membership-webhook-route-handler";
import { readPartnerWebhookSecrets } from "@/src/modules/partner-memberships/infrastructure/config/partner-webhook-secrets";
import { signPartnerWebhook } from "@/src/modules/partner-memberships/infrastructure/webhooks/partner-webhook-signature";

type ProcessEvent = Awaited<ReturnType<PartnerMembershipWebhookDependencies["createModules"]>>["partnerMemberships"]["useCases"]["processPartnerMembershipEvent"];

const secret = `whsec_${randomBytes(32).toString("base64")}`;
const now = new Date("2026-12-10T12:00:00Z");
const timestamp = String(now.getTime() / 1000);
const validBody = { type: "membership.activated", occurred_at: "2026-12-10T11:59:00Z", user: { external_id: "c-1", email: "ana@example.com", name: "Ana" }, membership: { plan: "pro", access_until: "2027-01-10T00:00:00Z" } };

function fixture() {
  const processPartnerMembershipEvent = vi.fn<ProcessEvent>(async () => ({ status: "recorded", outcome: "applied" }));
  const createModules = vi.fn(async () => ({ partnerMemberships: { useCases: { processPartnerMembershipEvent } } }));
  const handler = createPartnerMembershipWebhookRouteHandler({
    readSecrets: () => readPartnerWebhookSecrets({ PARTNER_WEBHOOK_SECRETS: JSON.stringify({ acme: [secret] }) }),
    now: () => now,
    createModules,
  });
  return { handler, processPartnerMembershipEvent };
}

function buildRequest(input: { body?: string; signingSecret?: string; partner?: string; webhookId?: string } = {}) {
  const body = input.body ?? JSON.stringify(validBody);
  const webhookId = input.webhookId ?? "msg_1";
  return new Request("https://example.test/api/webhooks/memberships", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-tutribu-partner": input.partner ?? "acme",
      "webhook-id": webhookId,
      "webhook-timestamp": timestamp,
      "webhook-signature": signPartnerWebhook({ secret: input.signingSecret ?? secret, webhookId, timestamp, body }),
    },
    body,
  });
}

describe("partner membership webhook route", () => {
  it("should apply a signed notice and answer 200 with its outcome", async () => {
    const own = fixture();
    const response = await own.handler(buildRequest());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ received: true, duplicate: false, outcome: "applied" });
    expect(own.processPartnerMembershipEvent).toHaveBeenCalledWith({
      partnerSlug: "acme", webhookId: "msg_1", type: "membership.activated", occurredAt: new Date("2026-12-10T11:59:00Z"),
      accessUntil: new Date("2027-01-10T00:00:00Z"), externalId: "c-1", email: "ana@example.com",
    });
  });

  it("should answer 200 to a repeated delivery so the partner stops retrying", async () => {
    const own = fixture();
    own.processPartnerMembershipEvent.mockResolvedValue({ status: "duplicate" });
    const response = await own.handler(buildRequest());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ received: true, duplicate: true, outcome: null });
  });

  it("should reject a wrong signature or an unknown partner with 401 before reading the body", async () => {
    const own = fixture();
    expect((await own.handler(buildRequest({ signingSecret: `whsec_${randomBytes(32).toString("base64")}` }))).status).toBe(401);
    expect((await own.handler(buildRequest({ partner: "otro" }))).status).toBe(401);
    expect(own.processPartnerMembershipEvent).not.toHaveBeenCalled();
  });

  it("should reject a signed body that does not follow the contract with 400", async () => {
    const own = fixture();
    const response = await own.handler(buildRequest({ body: JSON.stringify({ ...validBody, type: "membership.paused" }) }));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: "invalid_input" });
  });

  it("should answer 403 to a partner that is not enabled and 503 when the store fails", async () => {
    const own = fixture();
    own.processPartnerMembershipEvent.mockResolvedValueOnce({ status: "unknown_partner" });
    expect((await own.handler(buildRequest())).status).toBe(403);
    own.processPartnerMembershipEvent.mockRejectedValueOnce(new Error("database down"));
    expect((await own.handler(buildRequest({ webhookId: "msg_2" }))).status).toBe(503);
  });
});
