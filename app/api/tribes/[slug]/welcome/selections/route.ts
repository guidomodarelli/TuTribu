import { WELCOME_LINK_SELECTION_COPY } from "@/src/modules/tribes/constants/welcome-link-selection";
import { TRIBE_WELCOME_SELECTION_STATUS } from "@/src/modules/tribes/constants/tribe-welcome";
import { handleGuardedMemberRoute, type TribeRouteContext } from "@/app/api/member-route-scope";
import { HTTP_STATUS } from "@/app/api/route-http-status";
import { isPayloadObject } from "@/app/api/request-body-fields";

const WELCOME_SELECTION_ROUTE_LOG = {
  feature: "tribes",
  operation: "record-tribe-welcome-selection",
  recordFailureMessage: "Tribe welcome selection record failed",
} as const;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function createJsonResponse(
  body: Record<string, string>,
  status: number
): Response {
  return Response.json(body, { status });
}

function readWelcomeLinkId(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmedValue = value.trim();

  return UUID_PATTERN.test(trimmedValue) ? trimmedValue : null;
}

const MEMBER_ROUTE_SCOPE = {
  feature: WELCOME_SELECTION_ROUTE_LOG.feature,
  operation: WELCOME_SELECTION_ROUTE_LOG.operation,
  unauthorizedMessage: WELCOME_LINK_SELECTION_COPY.unauthorized,
} as const;

export async function POST(
  request: Request,
  context: TribeRouteContext
) {
  const { slug } = await context.params;
  let welcomeLinkId: string | null = null;

  return handleGuardedMemberRoute(
    request,
    MEMBER_ROUTE_SCOPE,
    {
      logMessage: WELCOME_SELECTION_ROUTE_LOG.recordFailureMessage,
      readMetadata: (viewerId) => ({ slug, viewerId, welcomeLinkId }),
      responseMessage: WELCOME_LINK_SELECTION_COPY.unexpected,
    },
    async ({ modules }) => {
      const parsedBody: unknown = await request.json().catch(() => null);

      if (!isPayloadObject(parsedBody)) {
        return createJsonResponse(
          { message: WELCOME_LINK_SELECTION_COPY.invalidPayload },
          HTTP_STATUS.badRequest
        );
      }

      welcomeLinkId = readWelcomeLinkId(parsedBody.welcomeLinkId);

      if (!welcomeLinkId) {
        return createJsonResponse(
          { message: WELCOME_LINK_SELECTION_COPY.invalidPayload },
          HTTP_STATUS.badRequest
        );
      }

      const result = await modules.tribes.useCases.recordTribeWelcomeSelection({
        tribeSlug: slug,
        welcomeLinkId,
      });

      switch (result.status) {
        case TRIBE_WELCOME_SELECTION_STATUS.recorded:
          return createJsonResponse(
            { message: WELCOME_LINK_SELECTION_COPY.recorded },
            HTTP_STATUS.ok
          );
        case TRIBE_WELCOME_SELECTION_STATUS.invalidLink:
          return createJsonResponse(
            { message: WELCOME_LINK_SELECTION_COPY.invalidLink },
            HTTP_STATUS.badRequest
          );
        case TRIBE_WELCOME_SELECTION_STATUS.forbidden:
        default:
          return createJsonResponse(
            { message: WELCOME_LINK_SELECTION_COPY.forbidden },
            HTTP_STATUS.forbidden
          );
      }
    }
  );
}
