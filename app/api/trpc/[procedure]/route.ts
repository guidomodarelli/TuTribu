import { fetchRequestHandler } from "@trpc/server/adapters/fetch";

import { revalidateTribeStoryAboutCache } from "@/src/modules/tribes/infrastructure/cache/tribe-story-about-cache-revalidation";
import { revalidateTribeRoundCache } from "@/src/modules/messages/infrastructure/cache/tribe-round-cache-revalidation";
import { hasAllowedRequestOrigin } from "@/src/modules/shared/infrastructure/http/has-allowed-request-origin";
import { appRouter } from "@/app/api/trpc/router";
import { ROUTES } from "@/src/constants/routes";
import { resolveRequestContext } from "@/src/modules/shared/infrastructure/observability/request-context";
import { createServerLogger } from "@/src/modules/shared/infrastructure/observability/server-logger";
import { summarizeErrorCauses } from "@/src/modules/shared/infrastructure/observability/error-cause-summary";
import { createRequestModules } from "@/src/modules/setup";

const PRIVATE_CACHE_CONTROL = "private, no-store";
const TRPC_ROUTE_LOG = {
  operation: "trpc-request",
  message: "tRPC procedure failed",
} as const;

/** Resolves one request-scoped Better Auth session and maps tRPC failures to safe responses. */
function handleTrpcRequest(request: Request) {
  const { requestId } = resolveRequestContext(request.headers);
  const logger = createServerLogger({
    feature: "platform",
    operation: TRPC_ROUTE_LOG.operation,
    requestId,
  });

  return fetchRequestHandler({
    endpoint: ROUTES.api.trpc,
    req: request,
    router: appRouter,
    createContext: async () => {
      const modules = await createRequestModules({ requestId });
      const member = await modules.auth.useCases.getAuthenticatedMember();

      return {
        authenticatedMemberId: member?.id ?? null,
        originAllowed: hasAllowedRequestOrigin(request),
        tribes: modules.tribes.useCases,
        subscriptions: modules.subscriptions.useCases,
        notifications: modules.notifications.useCases,
        channels: modules.messages.useCases,
        courses: modules.courses.useCases,
        messages: modules.messages.useCases,
        revalidateTribeRound: revalidateTribeRoundCache,
        revalidateStoryAbout: revalidateTribeStoryAboutCache,
      };
    },
    onError({ error, path }) {
      if (error.code !== "INTERNAL_SERVER_ERROR") return;
      logger.error({
        message: TRPC_ROUTE_LOG.message,
        metadata: { path, causes: summarizeErrorCauses(error) },
      });
    },
    responseMeta: () => ({ headers: { "Cache-Control": PRIVATE_CACHE_CONTROL } }),
  });
}

export { handleTrpcRequest as GET, handleTrpcRequest as POST };
