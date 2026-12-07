import { initTRPC, TRPCError } from "@trpc/server";
import { z } from "zod";

import { notificationInboxSchema, notificationMarkReadResponseSchema, notificationUnreadCountSchema } from "@/src/modules/notifications/application/results/notification-public-dto-schemas";
import { NOTIFICATION_MUTATION_STATUS } from "@/src/modules/notifications/constants/notifications";
import { notificationRouteParamsSchema } from "@/src/modules/notifications/infrastructure/api/notification-request-schemas";
import { NOTIFICATION_ROUTE_RESPONSE } from "@/src/modules/notifications/infrastructure/api/notification-route-http";
import type { createRequestModules } from "@/src/modules/setup";

type RequestModules = Awaited<ReturnType<typeof createRequestModules>>;

export type TrpcRequestContext = {
  authenticated: boolean;
  originAllowed: boolean;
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

const trpc = initTRPC.context<TrpcRequestContext>().create({
  errorFormatter({ error, path, shape }) {
    const message = error.code === "NOT_FOUND" && path === "notifications.markRead"
      ? NOTIFICATION_ROUTE_RESPONSE.notificationNotFoundMessage
      : TRPC_RESPONSE_MESSAGE[error.code] ?? TRPC_RESPONSE_MESSAGE.INTERNAL_SERVER_ERROR;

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
