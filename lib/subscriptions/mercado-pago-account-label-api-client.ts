import { browserTrpc } from "@/lib/trpc/browser-client";
import { mercadoPagoAccountLabelResponseSchema } from "@/src/modules/subscriptions/application/results/mercado-pago-account-label-public-dto-schemas";
import { MERCADO_PAGO_ACCOUNT_LABEL_COPY } from "@/src/modules/subscriptions/constants/mercado-pago-account-label";
import { readConfirmedSubscriptionMutation } from "./confirmed-subscription-mutation";

/** Confirms the alias of the same account before the editor commits a response. */
export function updateMercadoPagoAccountLabelRequest(
  input: Parameters<typeof browserTrpc.subscriptions.updateAccountLabel.mutate>[0]
) {
  return readConfirmedSubscriptionMutation(
    () => browserTrpc.subscriptions.updateAccountLabel.mutate(input),
    mercadoPagoAccountLabelResponseSchema.refine(
      ({ account }) => account.id.toLowerCase() === input.paymentIntegrationId.toLowerCase()
    ),
    MERCADO_PAGO_ACCOUNT_LABEL_COPY.unconfirmed
  );
}
