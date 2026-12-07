/**
 * Marks the synthetic free-join option as the tribe's current offering.
 *
 * @module tribe-free-join-current-route
 */

import { FREE_ENTRY_COPY } from "@/src/modules/subscriptions/constants/free-entry";
import { revalidateTribeStoryAboutCache } from "@/src/modules/tribes/infrastructure/cache/tribe-story-about-cache-revalidation";
import { TRIBE_SUBSCRIPTION_PRICE_STATUS } from "@/src/modules/subscriptions/constants/subscriptions";
import {
  createRouteJsonResponse,
  handleMemberRoute,
  type TribeRouteContext,
} from "@/app/api/member-route-scope";
import { HTTP_STATUS } from "@/app/api/route-http-status";

const FREE_JOIN_ROUTE_LOG = {
  failureMessage: "Tribe free-join current toggle failed",
  feature: "subscriptions",
  operation: "set-tribe-free-join-as-current",
} as const;

const MEMBER_ROUTE_SCOPE = {
  feature: FREE_JOIN_ROUTE_LOG.feature,
  operation: FREE_JOIN_ROUTE_LOG.operation,
  unauthorizedMessage: FREE_ENTRY_COPY.unauthorized,
} as const;

export async function POST(
  request: Request,
  context: TribeRouteContext
) {
  const { slug } = await context.params;

  return handleMemberRoute(
    request,
    MEMBER_ROUTE_SCOPE,
    {
      logMessage: FREE_JOIN_ROUTE_LOG.failureMessage,
      metadata: { slug },
      responseMessage: FREE_ENTRY_COPY.currentUnexpected,
    },
    async ({ modules }) => {
      const result = await modules.subscriptions.useCases.setTribeFreeJoinAsCurrent({
        tribeSlug: slug,
      });

      switch (result.status) {
        case TRIBE_SUBSCRIPTION_PRICE_STATUS.current:
          revalidateTribeStoryAboutCache(slug);

          return createRouteJsonResponse(
            { message: FREE_ENTRY_COPY.current },
            HTTP_STATUS.ok
          );
        case TRIBE_SUBSCRIPTION_PRICE_STATUS.notFound:
          return createRouteJsonResponse(
            { message: FREE_ENTRY_COPY.notFound },
            HTTP_STATUS.notFound
          );
        case TRIBE_SUBSCRIPTION_PRICE_STATUS.forbidden:
        default:
          return createRouteJsonResponse(
            { message: FREE_ENTRY_COPY.forbidden },
            HTTP_STATUS.forbidden
          );
      }
    }
  );
}
