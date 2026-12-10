/** Builds the partner memberships module from its ports. @module partner-memberships-setup */
import type { PartnerMembershipRepository } from "./domain/repositories/partner-membership-repository";
import {
  claimPendingPartnerMemberships,
  processPartnerMembershipEvent,
} from "./application/use-cases/manage-partner-memberships-use-cases";

/** @param dependencies - Concrete store injected by `src/modules/setup.ts`. @returns The module's use cases. */
export function buildPartnerMembershipsModule(dependencies: { partnerMembershipRepository: PartnerMembershipRepository }) {
  return {
    useCases: {
      processPartnerMembershipEvent: processPartnerMembershipEvent(dependencies),
      claimPendingPartnerMemberships: claimPendingPartnerMemberships(dependencies),
    },
  };
}
