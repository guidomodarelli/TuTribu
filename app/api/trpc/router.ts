import { initTRPC, TRPCError } from "@trpc/server";
import { z } from "zod";

import { notificationMarkReadResponseSchema, notificationUnreadCountSchema } from "@/src/modules/notifications/application/results/notification-public-dto-schemas";
import { NOTIFICATION_ROUTE_RESPONSE } from "@/src/modules/notifications/infrastructure/api/notification-route-http";
import type { createRequestModules } from "@/src/modules/setup";

type RequestModules = Awaited<ReturnType<typeof createRequestModules>>;

export type TrpcRequestContext = {
  authenticated: boolean;
  originAllowed: boolean;
  notifications: Pick<RequestModules["notifications"]["useCases"], "getUnreadNotificationCount" | "markAllNotificationsRead">;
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
  errorFormatter({ error, shape }) {
    const message =
      TRPC_RESPONSE_MESSAGE[error.code] ??
      TRPC_RESPONSE_MESSAGE.INTERNAL_SERVER_ERROR;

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

const notificationProcedure = memberProcedure.input(z.undefined());

/** Procedures used by the signed-in browser UI. */
export const appRouter = trpc.router({
  notifications: trpc.router({
    unreadCount: notificationProcedure
      .output(notificationUnreadCountSchema)
      .query(({ ctx }) => ctx.notifications.getUnreadNotificationCount()),
    markAllRead: notificationProcedure
      .use(({ ctx, next }) => {
        if (!ctx.originAllowed) throw new TRPCError({ code: "FORBIDDEN" });
        return next();
      })
      .output(notificationMarkReadResponseSchema)
      .mutation(({ ctx }) => ctx.notifications.markAllNotificationsRead()),
  }),
});

export type AppRouter = typeof appRouter;
