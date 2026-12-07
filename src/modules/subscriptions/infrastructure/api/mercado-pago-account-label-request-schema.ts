import { z } from "zod";

import { PAYMENT_INTEGRATION_ACCOUNT_LABEL_MAX_LENGTH } from "@/src/modules/subscriptions/constants/mercado-pago-account-label";

/** Request understood by the signed-in account alias procedure. */
export const updateMercadoPagoAccountLabelInputSchema = z.object({
  accountLabel: z.string().trim().min(1).max(PAYMENT_INTEGRATION_ACCOUNT_LABEL_MAX_LENGTH),
  paymentIntegrationId: z.uuid(),
  tribeSlug: z.string().trim().min(1),
});
