// @vitest-environment node
/** Covers the pure rules of partner paid periods and notice ordering. @module partner-membership-decision-tests */
import { describe, expect, it } from "vitest";
import { decidePartnerMembershipChange, type PartnerMembershipState } from "@/src/modules/partner-memberships/domain/services/partner-membership-decision";
import { extendPaidUntil, resolveAccessEndsAt, resolvePaidUntil } from "@/src/modules/partner-memberships/domain/services/partner-membership-period";

const empty: PartnerMembershipState = { paidUntil: null, canceledAt: null, revokedAt: null, lastEventAt: null };
const at = (iso: string) => new Date(iso);

describe("partner membership period", () => {
  it("should pay one calendar month when the notice has no access_until", () => {
    expect(resolvePaidUntil(at("2026-01-31T10:00:00Z"), null).toISOString()).toBe("2026-03-03T10:00:00.000Z");
    expect(resolvePaidUntil(at("2026-05-10T10:00:00Z"), null).toISOString()).toBe("2026-06-10T10:00:00.000Z");
  });

  it("should prefer the explicit access_until and add the grace days to the access end", () => {
    expect(resolvePaidUntil(at("2026-05-10T10:00:00Z"), at("2026-07-01T00:00:00Z")).toISOString()).toBe("2026-07-01T00:00:00.000Z");
    expect(resolveAccessEndsAt(at("2026-07-01T00:00:00Z"), 10).toISOString()).toBe("2026-07-11T00:00:00.000Z");
  });

  it("should never shorten a paid period", () => {
    expect(extendPaidUntil(at("2026-08-01T00:00:00Z"), at("2026-07-01T00:00:00Z")).toISOString()).toBe("2026-08-01T00:00:00.000Z");
    expect(extendPaidUntil(null, at("2026-07-01T00:00:00Z")).toISOString()).toBe("2026-07-01T00:00:00.000Z");
  });
});

describe("partner membership decision", () => {
  it("should grant an activation of a new subscriber", () => {
    const decision = decidePartnerMembershipChange(empty, { type: "membership.activated", occurredAt: at("2026-05-01T00:00:00Z"), paidUntil: at("2026-06-01T00:00:00Z") });
    expect(decision).toEqual({ effect: "grant", next: { paidUntil: at("2026-06-01T00:00:00Z"), canceledAt: null, revokedAt: null, lastEventAt: at("2026-05-01T00:00:00Z") } });
  });

  it("should keep the later paid period when an older renewal arrives late", () => {
    const current = { ...empty, paidUntil: at("2026-07-01T00:00:00Z"), lastEventAt: at("2026-06-01T00:00:00Z") };
    const decision = decidePartnerMembershipChange(current, { type: "membership.renewed", occurredAt: at("2026-05-01T00:00:00Z"), paidUntil: at("2026-06-01T00:00:00Z") });
    expect(decision.effect).toBe("grant");
    expect(decision.next.paidUntil).toEqual(at("2026-07-01T00:00:00Z"));
    expect(decision.next.lastEventAt).toEqual(at("2026-06-01T00:00:00Z"));
  });

  it("should keep access until the paid date when the subscriber cancels", () => {
    const current = { ...empty, paidUntil: at("2026-07-01T00:00:00Z"), lastEventAt: at("2026-06-01T00:00:00Z") };
    const decision = decidePartnerMembershipChange(current, { type: "membership.canceled", occurredAt: at("2026-06-10T00:00:00Z"), paidUntil: null });
    expect(decision).toEqual({ effect: "grant", next: { ...current, canceledAt: at("2026-06-10T00:00:00Z"), lastEventAt: at("2026-06-10T00:00:00Z") } });
  });

  it("should ignore a cancellation or revocation older than the last notice", () => {
    const current = { ...empty, paidUntil: at("2026-07-01T00:00:00Z"), lastEventAt: at("2026-06-01T00:00:00Z") };
    expect(decidePartnerMembershipChange(current, { type: "membership.canceled", occurredAt: at("2026-05-01T00:00:00Z"), paidUntil: null }).effect).toBe("stale");
    expect(decidePartnerMembershipChange(current, { type: "membership.revoked", occurredAt: at("2026-05-01T00:00:00Z"), paidUntil: null }).effect).toBe("stale");
  });

  it("should revoke, and only reactivate with an activation newer than the revocation", () => {
    const revoked = decidePartnerMembershipChange({ ...empty, paidUntil: at("2026-07-01T00:00:00Z"), lastEventAt: at("2026-06-01T00:00:00Z") },
      { type: "membership.revoked", occurredAt: at("2026-06-05T00:00:00Z"), paidUntil: null });
    expect(revoked.effect).toBe("revoke");
    expect(decidePartnerMembershipChange(revoked.next, { type: "membership.activated", occurredAt: at("2026-06-04T00:00:00Z"), paidUntil: at("2026-08-01T00:00:00Z") }).effect).toBe("stale");
    const reactivated = decidePartnerMembershipChange(revoked.next, { type: "membership.activated", occurredAt: at("2026-06-06T00:00:00Z"), paidUntil: at("2026-08-01T00:00:00Z") });
    expect(reactivated.effect).toBe("grant");
    expect(reactivated.next.revokedAt).toBeNull();
  });
});
