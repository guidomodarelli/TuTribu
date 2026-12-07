/** @vitest-environment node */
import { createTRPCClient, httpLink, routerType } from "@trpc/client";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { describe, expect, it, vi } from "vitest";

import { appRouter, type AppRouter, type TrpcRequestContext } from "@/app/api/trpc/router";
import { ROUTES } from "@/src/constants/routes";

const RPC_URL = "https://tutribu.example.test" + ROUTES.api.trpc;

function setupRpc(context: Partial<TrpcRequestContext> = {}) {
  const getUnreadNotificationCount = vi.fn(async () => ({ unreadCount: 3 }));
  const markAllNotificationsRead = vi.fn(async () => ({ unreadCount: 0 }));
  const routerContext = {
    authenticated: true,
    originAllowed: true,
    notifications: { getUnreadNotificationCount, markAllNotificationsRead },
    ...context,
  };
  const client = createTRPCClient({
    router: routerType<AppRouter>(),
    links: [
      httpLink({
        url: RPC_URL,
        fetch: (input, init) =>
          fetchRequestHandler({
            endpoint: ROUTES.api.trpc,
            req: new Request(input, init),
            router: appRouter,
            createContext: () => routerContext,
          }),
      }),
    ],
  });

  return { client, getUnreadNotificationCount, markAllNotificationsRead };
}

describe("notification RPC", () => {
  it("returns an unread count and reconciles the count after marking all as read", async () => {
    const { client, getUnreadNotificationCount, markAllNotificationsRead } = setupRpc();

    await expect(client.notifications.unreadCount.query()).resolves.toEqual({ unreadCount: 3 });
    await expect(client.notifications.markAllRead.mutate()).resolves.toEqual({ unreadCount: 0 });
    expect(getUnreadNotificationCount).toHaveBeenCalledOnce();
    expect(markAllNotificationsRead).toHaveBeenCalledOnce();
  });

  it("rejects calls without an authenticated member before touching their inbox", async () => {
    const { client, getUnreadNotificationCount, markAllNotificationsRead } = setupRpc({
      authenticated: false,
    });

    await expect(client.notifications.unreadCount.query()).rejects.toMatchObject({
      data: { code: "UNAUTHORIZED", httpStatus: 401 },
    });
    await expect(client.notifications.markAllRead.mutate()).rejects.toMatchObject({
      data: { code: "UNAUTHORIZED", httpStatus: 401 },
    });
    expect(getUnreadNotificationCount).not.toHaveBeenCalled();
    expect(markAllNotificationsRead).not.toHaveBeenCalled();
  });

  it("rejects a cross-origin write without marking notifications as read", async () => {
    const { client, markAllNotificationsRead } = setupRpc({ originAllowed: false });

    await expect(client.notifications.markAllRead.mutate()).rejects.toMatchObject({
      data: { code: "FORBIDDEN", httpStatus: 403 },
    });
    expect(markAllNotificationsRead).not.toHaveBeenCalled();
  });

  it("rejects an invalid output without exposing its original value", async () => {
    const { client } = setupRpc({
      notifications: {
        getUnreadNotificationCount: async () => ({ unreadCount: -42 }),
        markAllNotificationsRead: async () => ({ unreadCount: 0 }),
      },
    });

    await expect(client.notifications.unreadCount.query()).rejects.toMatchObject({
      data: { code: "INTERNAL_SERVER_ERROR", httpStatus: 500 },
      message: "No pudimos completar la solicitud. Intentá de nuevo.",
    });
  });
});
