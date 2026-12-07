/**
 * Handles current subscription price selection.
 *
 * @module tribe-subscription-price-current-route
 */

import { CURRENT_SUBSCRIPTION_PRICE_COPY } from "@/src/modules/subscriptions/constants/current-subscription-price";
import { revalidateTribeStoryAboutCache } from "@/src/modules/tribes/infrastructure/cache/tribe-story-about-cache-revalidation";
import { TRIBE_SUBSCRIPTION_PRICE_STATUS, TRIBE_SUBSCRIPTION_PRODUCT_KEY } from "@/src/modules/subscriptions/constants/subscriptions";
import {
  createRouteJsonResponse,
  type TribeRouteContext,
} from "@/app/api/member-route-scope";
import { HTTP_STATUS } from "@/app/api/route-http-status";
import { handlePriceMemberRoute } from "../price-member-route";

const CURRENT_PRICE_ROUTE_LOG = {
  failureMessage: "Tribe subscription current price update failed",
  feature: "subscriptions",
  operation: "make-tribe-subscription-price-current",
} as const;

const CURRENT_PRICE_ROUTE_RESPONSE = {
  unauthorizedMessage: CURRENT_SUBSCRIPTION_PRICE_COPY.unauthorized,
  unexpectedMessage: CURRENT_SUBSCRIPTION_PRICE_COPY.unexpected,
} as const;

export async function POST(
  request: Request,
  context: TribeRouteContext<{ priceId: string }>
) {
  return handlePriceMemberRoute(
    request,
    context,
    { log: CURRENT_PRICE_ROUTE_LOG, response: CURRENT_PRICE_ROUTE_RESPONSE },
    async ({ modules, priceId, slug }) => {
      const result =
        await modules.subscriptions.useCases.makeTribeSubscriptionPriceCurrent({
          priceId,
          tribeSlug: slug,
        });

      switch (result.status) {
        case TRIBE_SUBSCRIPTION_PRICE_STATUS.current:
          if (result.price.productKey !== TRIBE_SUBSCRIPTION_PRODUCT_KEY.academy) {
            revalidateTribeStoryAboutCache(slug);
          }

          return createRouteJsonResponse(
            {
              message: CURRENT_SUBSCRIPTION_PRICE_COPY.updated,
              price: result.price,
            },
            HTTP_STATUS.ok
          );
        case TRIBE_SUBSCRIPTION_PRICE_STATUS.notFound:
          return createRouteJsonResponse(
            { message: CURRENT_SUBSCRIPTION_PRICE_COPY.notFound },
            HTTP_STATUS.notFound
          );
        case TRIBE_SUBSCRIPTION_PRICE_STATUS.forbidden:
        case TRIBE_SUBSCRIPTION_PRICE_STATUS.canceled:
        case TRIBE_SUBSCRIPTION_PRICE_STATUS.created:
        case TRIBE_SUBSCRIPTION_PRICE_STATUS.deleted:
        case TRIBE_SUBSCRIPTION_PRICE_STATUS.hasLinkedInvitations:
        case TRIBE_SUBSCRIPTION_PRICE_STATUS.hasSubscribers:
        case TRIBE_SUBSCRIPTION_PRICE_STATUS.invalidInput:
        case TRIBE_SUBSCRIPTION_PRICE_STATUS.limitReached:
        case TRIBE_SUBSCRIPTION_PRICE_STATUS.missingIntegration:
        case TRIBE_SUBSCRIPTION_PRICE_STATUS.setupRequired:
        case TRIBE_SUBSCRIPTION_PRICE_STATUS.updated:
        default:
          return createRouteJsonResponse(
            { message: CURRENT_SUBSCRIPTION_PRICE_COPY.forbidden },
            HTTP_STATUS.forbidden
          );
      }
    }
  );
}
