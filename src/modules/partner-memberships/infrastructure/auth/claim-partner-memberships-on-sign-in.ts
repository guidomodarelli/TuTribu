/** Claims pending partner subscriptions when an account signs in. @module claim-partner-memberships-on-sign-in */
import "server-only";
import { createServerLogger } from "@/src/modules/shared/infrastructure/observability/server-logger";
import { summarizeErrorCauses } from "@/src/modules/shared/infrastructure/observability/error-cause-summary";

const CLAIM_OPERATION = { feature: "partner-memberships", operation: "claim-partner-memberships-on-sign-in", requestId: "better-auth-session-create" } as const;

/**
 * Runs after Better Auth creates a session: a partner notice that arrived before the person had an account is
 * linked to it (by verified email) and grants its access. A failure is logged and never blocks the sign-in; the
 * next sign-in or the partner's next notice applies it.
 * @param userId - Account of the new session.
 */
export async function claimPartnerMembershipsOnSignIn(userId: string): Promise<void> {
  try {
    const { createPartnerMembershipModules } = await import("@/src/modules/setup");
    const modules = await createPartnerMembershipModules();
    await modules.partnerMemberships.useCases.claimPendingPartnerMemberships(userId);
  } catch (error) {
    createServerLogger(CLAIM_OPERATION).error({
      message: "PartnerMemberships:claimPendingForUser failed",
      metadata: { userId, causes: summarizeErrorCauses(error) },
    });
  }
}
