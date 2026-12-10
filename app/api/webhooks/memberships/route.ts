/** Receives signed membership notices from partners (`POST /api/webhooks/memberships`). @module partner-membership-webhook-route */
import { createPartnerMembershipModules } from "@/src/modules/setup";
import { readPartnerWebhookSecrets } from "@/src/modules/partner-memberships/infrastructure/config/partner-webhook-secrets";
import { createPartnerMembershipWebhookRouteHandler } from "@/src/modules/partner-memberships/infrastructure/api/partner-membership-webhook-route-handler";

export const POST = createPartnerMembershipWebhookRouteHandler({
  readSecrets: () => readPartnerWebhookSecrets(process.env),
  now: () => new Date(),
  createModules: () => createPartnerMembershipModules(),
});
