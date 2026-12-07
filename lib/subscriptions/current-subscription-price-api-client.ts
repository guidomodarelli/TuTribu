import { browserTrpc } from "@/lib/trpc/browser-client";
import { CURRENT_SUBSCRIPTION_PRICE_COPY } from "@/src/modules/subscriptions/constants/current-subscription-price";
import { currentSubscriptionPriceResponseSchema } from "@/src/modules/subscriptions/application/results/current-subscription-price-public-dto-schema";
import { readConfirmedSubscriptionMutation } from "./confirmed-subscription-mutation";

/** Confirms which price actually became current before replacing the selection in Precios. */
export function selectCurrentSubscriptionPriceRequest(
  input: Parameters<typeof browserTrpc.subscriptions.selectCurrentPrice.mutate>[0]
) {
  return readConfirmedSubscriptionMutation(
    () => browserTrpc.subscriptions.selectCurrentPrice.mutate(input),
    currentSubscriptionPriceResponseSchema.refine(
      ({ price }) => price.id.toLowerCase() === input.priceId.toLowerCase()
    ),
    CURRENT_SUBSCRIPTION_PRICE_COPY.unconfirmed
  );
}
