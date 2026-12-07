import { z } from "zod";

import { TRIBE_SUBSCRIPTION_PRODUCT_KEY } from "@/src/modules/subscriptions/constants/subscriptions";

const CANCELLATION_PRODUCT_PARAMETER = "product";
const cancellationProductsSchema = z.array(z.enum(TRIBE_SUBSCRIPTION_PRODUCT_KEY)).max(1);

/** Selects the intended product without treating an unknown or repeated choice as membership. */
export function readSubscriptionCancellationProduct(searchParams: URLSearchParams) {
  const products = cancellationProductsSchema.safeParse(searchParams.getAll(CANCELLATION_PRODUCT_PARAMETER));

  return products.success
    ? (products.data[0] ?? TRIBE_SUBSCRIPTION_PRODUCT_KEY.membership)
    : null;
}
