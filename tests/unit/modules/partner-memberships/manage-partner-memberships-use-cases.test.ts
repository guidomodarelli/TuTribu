// @vitest-environment node
/** Covers how notices become store commands, with a double of the domain port. @module manage-partner-memberships-use-cases-tests */
import { describe, expect, it } from "vitest";
import { processPartnerMembershipEvent } from "@/src/modules/partner-memberships/application/use-cases/manage-partner-memberships-use-cases";
import type { PartnerMembershipRepository, RecordPartnerMembershipEventCommand } from "@/src/modules/partner-memberships/domain/repositories/partner-membership-repository";

/** In-memory port double that records commands. */
function createRepository() {
  const commands: RecordPartnerMembershipEventCommand[] = [];
  const repository: PartnerMembershipRepository = {
    recordEvent: async (command) => { commands.push(command); return { status: "recorded", outcome: "applied" }; },
    claimPendingForUser: async () => 0,
  };
  return { commands, repository };
}

const base = { partnerSlug: "acme", webhookId: "msg_1", occurredAt: new Date("2026-05-10T10:00:00Z"), externalId: "c-1", email: " Ana@Example.COM " };

describe("process partner membership event", () => {
  it("should pay one month on an activation without access_until and normalize the email", async () => {
    const { commands, repository } = createRepository();
    await processPartnerMembershipEvent({ partnerMembershipRepository: repository })({ ...base, type: "membership.activated", accessUntil: null });
    expect(commands[0]).toMatchObject({ paidUntil: new Date("2026-06-10T10:00:00Z"), email: "ana@example.com" });
  });

  it("should not invent a paid period for a cancellation or revocation without date", async () => {
    const { commands, repository } = createRepository();
    const process = processPartnerMembershipEvent({ partnerMembershipRepository: repository });
    await process({ ...base, type: "membership.canceled", accessUntil: null });
    await process({ ...base, type: "membership.revoked", accessUntil: new Date("2026-09-01T00:00:00Z") });
    expect(commands.map((command) => command.paidUntil)).toEqual([null, null]);
  });
});
