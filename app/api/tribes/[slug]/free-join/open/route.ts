/**
 * Toggles the tokenless free open join for a free tribe. It lives next to the
 * free-join current toggle because both answer the same product question: how
 * members get in.
 *
 * @module tribe-open-free-join-route
 */

import { setOpenFreeEntryResponseSchema } from "@/src/modules/subscriptions/application/results/free-entry-public-dto-schemas";
import { FREE_ENTRY_COPY } from "@/src/modules/subscriptions/constants/free-entry";
import { TRIBE_SUBSCRIPTION_PRICE_STATUS } from "@/src/modules/subscriptions/constants/subscriptions";
import { revalidateTribeStoryAboutCache } from "@/src/modules/tribes/infrastructure/cache/tribe-story-about-cache-revalidation";
import {
  createRouteJsonResponse,
  handleMemberRoute,
  type TribeRouteContext,
} from "@/app/api/member-route-scope";
import { HTTP_STATUS } from "@/app/api/route-http-status";
import { readPayloadObjectBody } from "@/app/api/request-body-fields";

const OPEN_FREE_JOIN_ROUTE_LOG = {
  failureMessage: "Tribe open free join toggle failed",
  feature: "subscriptions",
  operation: "set-tribe-open-free-join",
} as const;

const MEMBER_ROUTE_SCOPE = {
  feature: OPEN_FREE_JOIN_ROUTE_LOG.feature,
  operation: OPEN_FREE_JOIN_ROUTE_LOG.operation,
  unauthorizedMessage: FREE_ENTRY_COPY.unauthorized,
} as const;

export async function PUT(
  request: Request,
  context: TribeRouteContext
) {
  const { slug } = await context.params;

  return handleMemberRoute(
    request,
    MEMBER_ROUTE_SCOPE,
    {
      logMessage: OPEN_FREE_JOIN_ROUTE_LOG.failureMessage,
      metadata: { slug },
      responseMessage: FREE_ENTRY_COPY.openJoinUnexpected,
    },
    async ({ modules }) => {
      const parsedBody = await readPayloadObjectBody(request);

      if (!parsedBody || typeof parsedBody.enabled !== "boolean") {
        return createRouteJsonResponse(
          { message: FREE_ENTRY_COPY.invalid },
          HTTP_STATUS.badRequest
        );
      }

      const enabled = parsedBody.enabled;
      const result = await modules.subscriptions.useCases.setTribeOpenFreeJoin({
        enabled,
        tribeSlug: slug,
      });

      if (result.status === TRIBE_SUBSCRIPTION_PRICE_STATUS.current) {
        revalidateTribeStoryAboutCache(slug);

        return createRouteJsonResponse(
          setOpenFreeEntryResponseSchema.parse({
            message: enabled ? FREE_ENTRY_COPY.enabled : FREE_ENTRY_COPY.disabled,
            openFreeJoinEnabled: enabled,
          }),
          HTTP_STATUS.ok
        );
      }

      return createRouteJsonResponse(
        { message: FREE_ENTRY_COPY.openJoinForbidden },
        HTTP_STATUS.forbidden
      );
    }
  );
}
