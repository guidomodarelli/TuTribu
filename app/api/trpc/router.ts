import { initTRPC, TRPCError } from "@trpc/server";
import { z } from "zod";

import { notificationInboxSchema, notificationMarkReadResponseSchema, notificationUnreadCountSchema } from "@/src/modules/notifications/application/results/notification-public-dto-schemas";
import { NOTIFICATION_MUTATION_STATUS } from "@/src/modules/notifications/constants/notifications";
import { notificationRouteParamsSchema } from "@/src/modules/notifications/infrastructure/api/notification-request-schemas";
import { NOTIFICATION_ROUTE_RESPONSE } from "@/src/modules/notifications/infrastructure/api/notification-route-http";
import type { TribeInvitationCreationResult } from "@/src/modules/tribes/application/results/tribe-invitation-result";
import { TRIBE_INVITATION_CREATION_COPY, TRIBE_INVITATION_REVOCATION_COPY, TRIBE_INVITATION_STATUS } from "@/src/modules/tribes/constants/tribe-invitations";
import { createTribeInvitationInputSchema, revokeTribeInvitationInputSchema } from "@/src/modules/tribes/infrastructure/api/schemas/tribe-invitation-request-schema";
import { tribeInvitationCreationResponseSchema, tribeInvitationRevocationResponseSchema } from "@/src/modules/tribes/application/results/tribe-invitation-public-dto-schemas";
import { resolvePublicAppBaseUrl } from "@/src/modules/shared/infrastructure/backend/public-app-base-url";
import type { createRequestModules } from "@/src/modules/setup";

type RequestModules = Awaited<ReturnType<typeof createRequestModules>>;

export type TrpcRequestContext = {
  authenticated: boolean;
  originAllowed: boolean;
  tribes: Pick<RequestModules["tribes"]["useCases"], "createTribeInvitation" | "revokeTribeInvitation">;
  notifications: Pick<RequestModules["notifications"]["useCases"], "getNotificationInbox" | "getUnreadNotificationCount" | "markAllNotificationsRead" | "markNotificationRead">;
};

const TRPC_RESPONSE_MESSAGE: Partial<Record<TRPCError["code"], string>> = {
  BAD_REQUEST: "No pudimos procesar la solicitud.",
  FORBIDDEN: "No pudimos autorizar esta acción desde ese origen.",
  INTERNAL_SERVER_ERROR: "No pudimos completar la solicitud. Intentá de nuevo.",
  METHOD_NOT_SUPPORTED: "Esta acción no está disponible.",
  NOT_FOUND: "No encontramos la acción solicitada.",
  UNAUTHORIZED: NOTIFICATION_ROUTE_RESPONSE.unauthorizedMessage,
} as const;

const INVITATION_REVOCATION_PROCEDURE = "invitations.revoke";
const INVITATION_REVOCATION_RPC_MESSAGE: Partial<Record<TRPCError["code"], string>> = {
  FORBIDDEN: TRIBE_INVITATION_CREATION_COPY.forbidden,
  NOT_FOUND: TRIBE_INVITATION_REVOCATION_COPY.notFound,
  UNAUTHORIZED: TRIBE_INVITATION_CREATION_COPY.unauthorized,
};
const INVITATION_PROCEDURE = "invitations.create";
const INVITATION_RPC_MESSAGE: Partial<Record<TRPCError["code"], string>> = {
  BAD_REQUEST: "Revisá el plan asociado y los datos opcionales de la invitación.",
  CONFLICT: TRIBE_INVITATION_CREATION_COPY.planUnavailable,
  FORBIDDEN: TRIBE_INVITATION_CREATION_COPY.forbidden,
  NOT_FOUND: TRIBE_INVITATION_CREATION_COPY.notFound,
  UNAUTHORIZED: TRIBE_INVITATION_CREATION_COPY.unauthorized,
};

type InvitationCreationFailureCode = Exclude<
  TribeInvitationCreationResult,
  { status: typeof TRIBE_INVITATION_STATUS.created }
>["status"];

/** Retains the unsuccessful invitation outcome for server-side diagnostics. */
class InvitationCreationError extends Error {
  override name = "InvitationCreationError";

  constructor(readonly code: InvitationCreationFailureCode) {
    super("Tribe invitation creation was rejected");
  }
}

const INVITATION_ERROR_CODE: Partial<Record<
  InvitationCreationFailureCode,
  TRPCError["code"]
>> = {
  [TRIBE_INVITATION_STATUS.forbidden]: "FORBIDDEN",
  [TRIBE_INVITATION_STATUS.invalid]: "BAD_REQUEST",
  [TRIBE_INVITATION_STATUS.invalidAssociation]: "BAD_REQUEST",
  [TRIBE_INVITATION_STATUS.invalidReferralMetadata]: "BAD_REQUEST",
  [TRIBE_INVITATION_STATUS.notFound]: "NOT_FOUND",
  [TRIBE_INVITATION_STATUS.planUnavailable]: "CONFLICT",
};

const trpc = initTRPC.context<TrpcRequestContext>().create({
  errorFormatter({ error, path, shape }) {
    const scopeMessage = path === INVITATION_PROCEDURE
      ? INVITATION_RPC_MESSAGE[error.code]
      : undefined;
    const revocationMessage = path === INVITATION_REVOCATION_PROCEDURE
      ? INVITATION_REVOCATION_RPC_MESSAGE[error.code]
      : undefined;
    const message = error.code === "NOT_FOUND" && path === "notifications.markRead"
      ? NOTIFICATION_ROUTE_RESPONSE.notificationNotFoundMessage
      : scopeMessage ?? revocationMessage ?? TRPC_RESPONSE_MESSAGE[error.code] ?? TRPC_RESPONSE_MESSAGE.INTERNAL_SERVER_ERROR;

    return {
      code: shape.code,
      message,
      data: { code: shape.data.code, httpStatus: shape.data.httpStatus },
    };
  },
});

const memberProcedure = trpc.procedure.use(({ ctx, next }) => {
  if (!ctx.authenticated) throw new TRPCError({ code: "UNAUTHORIZED" });
  return next();
});

const memberMutation = memberProcedure.use(({ ctx, next }) => {
  if (!ctx.originAllowed) throw new TRPCError({ code: "FORBIDDEN" });
  return next();
});

/** Procedures used by the signed-in browser UI. */
export const appRouter = trpc.router({
  invitations: trpc.router({
    create: memberMutation
      .input(createTribeInvitationInputSchema)
      .output(tribeInvitationCreationResponseSchema)
      .mutation(async ({ ctx, input }) => {
        const result = await ctx.tribes.createTribeInvitation({
          ...input,
          baseUrl: resolvePublicAppBaseUrl(),
        });

        if (result.status !== TRIBE_INVITATION_STATUS.created) {
          throw new TRPCError({
            code: INVITATION_ERROR_CODE[result.status] ?? "INTERNAL_SERVER_ERROR",
            cause: new InvitationCreationError(result.status),
          });
        }

        return {
          invitation: result.invitation,
          invitationUrl: result.invitationUrl,
          message: TRIBE_INVITATION_CREATION_COPY.created,
        };
      }),
    revoke: memberMutation
      .input(revokeTribeInvitationInputSchema)
      .output(tribeInvitationRevocationResponseSchema)
      .mutation(async ({ ctx, input }) => {
        const result = await ctx.tribes.revokeTribeInvitation(input);

        if (result.status !== TRIBE_INVITATION_STATUS.revoked) {
          throw new TRPCError({
            code: result.status === TRIBE_INVITATION_STATUS.notFound ? "NOT_FOUND" : "FORBIDDEN",
          });
        }

        return { message: TRIBE_INVITATION_REVOCATION_COPY.revoked, status: result.status };
      }),
  }),
  notifications: trpc.router({
    inbox: memberProcedure
      .input(z.undefined())
      .output(notificationInboxSchema)
      .query(({ ctx }) => ctx.notifications.getNotificationInbox()),
    unreadCount: memberProcedure
      .input(z.undefined())
      .output(notificationUnreadCountSchema)
      .query(({ ctx }) => ctx.notifications.getUnreadNotificationCount()),
    markAllRead: memberMutation
      .input(z.undefined())
      .output(notificationMarkReadResponseSchema)
      .mutation(({ ctx }) => ctx.notifications.markAllNotificationsRead()),
    markRead: memberMutation
      .input(notificationRouteParamsSchema)
      .output(notificationMarkReadResponseSchema)
      .mutation(async ({ ctx, input }) => {
        const result = await ctx.notifications.markNotificationRead(input);
        if (result.status !== NOTIFICATION_MUTATION_STATUS.marked) {
          throw new TRPCError({ code: "NOT_FOUND" });
        }

        return { unreadCount: result.unreadCount };
      }),
  }),
});

export type AppRouter = typeof appRouter;
