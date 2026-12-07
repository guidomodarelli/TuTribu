/** @vitest-environment node */
import { createTRPCClient, httpLink, routerType } from "@trpc/client";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { afterEach, describe, expect, it, vi } from "vitest";

import { appRouter, type AppRouter, type TrpcRequestContext } from "@/app/api/trpc/router";
import { ROUTES } from "@/src/constants/routes";
import { summarizeErrorCauses } from "@/src/modules/shared/infrastructure/observability/error-cause-summary";

const RPC_URL = "https://tutribu.example.test" + ROUTES.api.trpc;

type RpcOverrides = Partial<Omit<TrpcRequestContext, "courses" | "notifications" | "subscriptions" | "tribes">> & {
  courses?: Partial<TrpcRequestContext["courses"]>;
  notifications?: Partial<TrpcRequestContext["notifications"]>;
  subscriptions?: Partial<TrpcRequestContext["subscriptions"]>;
  tribes?: Partial<TrpcRequestContext["tribes"]>;
};

const NOTIFICATION_ID = "af24233e-0299-4db8-b036-3bc0d81db363";

afterEach(() => vi.unstubAllEnvs());

function setupRpc({ courses, notifications, subscriptions, tribes, ...context }: RpcOverrides = {}) {
  const getUnreadNotificationCount = vi.fn(async () => ({ unreadCount: 3 }));
  const markAllNotificationsRead = vi.fn(async () => ({ unreadCount: 0 }));
  const getNotificationInbox = vi.fn(async () => ({ notifications: [], unreadCount: 3 }));
  const markNotificationRead = vi.fn<TrpcRequestContext["notifications"]["markNotificationRead"]>(
    async () => ({ status: "marked", unreadCount: 2 })
  );
  const routerContext = {
    authenticatedMemberId: "session-member",
    channels: {
      createTribeChannel: async () => ({ status: "forbidden" as const }),
      updateTribeChannel: async () => ({ status: "forbidden" as const }),
      deleteTribeChannel: async () => ({ status: "forbidden" as const }),
    },
    courses: {
      createLessonComment: async () => ({ status: "forbidden" as const }),
      deleteLessonComment: async () => ({ status: "forbidden" as const }),
      listLessonComments: async () => ({ status: "forbidden" as const }),
      setLessonCompletion: async () => ({ status: "forbidden" as const }),
      ...courses,
    },
    messages: { deleteTribeMessage: async () => ({ status: "forbidden" as const }) },
    originAllowed: true,
    revalidateTribeRound: () => undefined,
    revalidateStoryAbout: () => undefined,
    subscriptions: {
      makeTribeSubscriptionPriceCurrent: async () => ({ status: "forbidden" as const }),
      setTribeFreeJoinAsCurrent: async () => ({ status: "forbidden" as const }),
      setTribeOpenFreeJoin: async () => ({ status: "forbidden" as const }),
      updateTribePaymentIntegrationAccountLabel: async () => ({ status: "forbidden" as const }),
      ...subscriptions,
    },
    tribes: {
      createTribeInvitation: async () => ({ status: "forbidden" as const }),
      revokeTribeInvitation: async () => ({ status: "forbidden" as const }),
      recordTribeWelcomeSelection: async () => ({ status: "forbidden" as const }),
      updateTribeInvitationReferralMetadata: async () => ({ status: "forbidden" as const }),
      updateTribeInvitationSubscriptionAssociation: async () => ({ status: "forbidden" as const }),
      ...tribes,
    },
    notifications: { getNotificationInbox, getUnreadNotificationCount, markAllNotificationsRead, markNotificationRead, ...notifications },
    ...context,
  };
  const observeFailure = vi.fn();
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
            onError: ({ error }) => observeFailure(summarizeErrorCauses(error)),
          }),
      }),
    ],
  });

  return { client, getUnreadNotificationCount, markAllNotificationsRead, markNotificationRead, observeFailure };
}

describe("notification RPC", () => {
  it("returns an unread count and reconciles the count after marking all as read", async () => {
    const { client, getUnreadNotificationCount, markAllNotificationsRead } = setupRpc();

    await expect(client.notifications.unreadCount.query()).resolves.toEqual({ unreadCount: 3 });
    await expect(client.notifications.markAllRead.mutate()).resolves.toEqual({ unreadCount: 0 });
    expect(getUnreadNotificationCount).toHaveBeenCalledOnce();
    expect(markAllNotificationsRead).toHaveBeenCalledOnce();
  });

  it("loads the inbox and passes the requested notification to the own-recipient write", async () => {
    const { client, markNotificationRead } = setupRpc();

    await expect(client.notifications.inbox.query()).resolves.toEqual({ notifications: [], unreadCount: 3 });
    await expect(client.notifications.markRead.mutate({ notificationId: NOTIFICATION_ID }))
      .resolves.toEqual({ unreadCount: 2 });
    expect(markNotificationRead).toHaveBeenCalledExactlyOnceWith({ notificationId: NOTIFICATION_ID });
  });

  it("rejects an invalid notification id before calling the write", async () => {
    const { client, markNotificationRead } = setupRpc();

    await expect(client.notifications.markRead.mutate({ notificationId: "invalid" })).rejects.toMatchObject({
      data: { code: "BAD_REQUEST", httpStatus: 400 },
    });
    expect(markNotificationRead).not.toHaveBeenCalled();
  });

  it("answers 404 when the member cannot see the selected notification", async () => {
    const { client } = setupRpc({
      notifications: { markNotificationRead: async () => ({ status: "not_found" }) },
    });

    await expect(client.notifications.markRead.mutate({ notificationId: NOTIFICATION_ID })).rejects.toMatchObject({
      data: { code: "NOT_FOUND", httpStatus: 404 },
      message: "No encontramos esa notificación.",
    });
  });

  it("rejects calls without an authenticated member before touching their inbox", async () => {
    const { client, getUnreadNotificationCount, markAllNotificationsRead } = setupRpc({
      authenticatedMemberId: null,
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

describe("invitation creation RPC", () => {
  const tribeSlug = "matematica-pro";

  it("accepts only the associated plan and returns the saved link", async () => {
    vi.stubEnv("BETTER_AUTH_URL", "https://tutribu.example.test");
    const invitationUrl = "https://tutribu.example.test/matematica-pro/invitar/example";
    const createTribeInvitation = vi.fn<TrpcRequestContext["tribes"]["createTribeInvitation"]>(async () => ({
      invitation: {
        campaignName: null,
        channel: null,
        createdAt: "2026-12-07T01:00:00Z",
        createdByName: null,
        id: "test-invitation",
        invitationUrl,
        referrerHandle: null,
        subscriptionAssociation: { type: "free" },
      },
      invitationUrl,
      status: "created",
    }));
    const { client } = setupRpc({ tribes: { createTribeInvitation } });

    await expect(client.invitations.create.mutate({
      tribeSlug,
      subscriptionAssociation: { type: "free" },
    })).resolves.toMatchObject({ invitationUrl, invitation: { subscriptionAssociation: { type: "free" } } });
    expect(createTribeInvitation).toHaveBeenCalledExactlyOnceWith({
      baseUrl: "https://tutribu.example.test",
      tribeSlug,
      subscriptionAssociation: { type: "free" },
    });
  });

  it("preserves missing invitation storage as a diagnostic cause without exposing it to the browser", async () => {
    vi.stubEnv("BETTER_AUTH_URL", "https://tutribu.example.test");
    const { client, observeFailure } = setupRpc({
      tribes: { createTribeInvitation: async () => ({ status: "setup_required" }) },
    });

    await expect(client.invitations.create.mutate({
      tribeSlug,
      subscriptionAssociation: { type: "free" },
    })).rejects.toMatchObject({
      data: { code: "INTERNAL_SERVER_ERROR", httpStatus: 500 },
      message: "No pudimos completar la solicitud. Intentá de nuevo.",
    });
    expect(observeFailure).toHaveBeenCalledWith(expect.arrayContaining([
      { name: "InvitationCreationError", code: "setup_required" },
    ]));
  });

  it("answers conflict when the selected plan was removed before submission", async () => {
    vi.stubEnv("BETTER_AUTH_URL", "https://tutribu.example.test");
    const { client } = setupRpc({
      tribes: { createTribeInvitation: async () => ({ status: "plan_unavailable" }) },
    });

    await expect(client.invitations.create.mutate({
      tribeSlug,
      subscriptionAssociation: { type: "specific", priceId: NOTIFICATION_ID },
    })).rejects.toMatchObject({
      data: { code: "CONFLICT", httpStatus: 409 },
      message: "Este plan ya no está disponible para invitaciones. Elegí otro plan asociado.",
    });
  });
});

describe("invitation revocation RPC", () => {
  const input = { tribeSlug: "matematica-pro", invitationId: "a0bdfe72-aa58-4b15-af01-050990f69223" };

  it("confirms that the selected link was revoked", async () => {
    const revokeTribeInvitation = vi.fn<TrpcRequestContext["tribes"]["revokeTribeInvitation"]>(
      async () => ({ status: "revoked" })
    );
    const { client } = setupRpc({ tribes: { revokeTribeInvitation } });

    await expect(client.invitations.revoke.mutate(input)).resolves.toEqual({
      message: "Invitación revocada.",
      status: "revoked",
    });
    expect(revokeTribeInvitation).toHaveBeenCalledExactlyOnceWith(input);
  });

  it("answers 404 when the revocation cannot find that invitation", async () => {
    const { client } = setupRpc({
      tribes: { revokeTribeInvitation: async () => ({ status: "not_found" }) },
    });

    await expect(client.invitations.revoke.mutate(input)).rejects.toMatchObject({
      data: { code: "NOT_FOUND", httpStatus: 404 },
      message: "No pudimos encontrar la invitación.",
    });
  });
});

describe("channel management RPC", () => {
  const tribeSlug = "matematica-pro";
  const input = { tribeSlug, name: "Novedades", emoji: "⭐" };

  it("asks visitors to sign in to manage channels", async () => {
    const { client } = setupRpc({ authenticatedMemberId: null });

    await expect(client.channels.create.mutate(input)).rejects.toMatchObject({
      data: { code: "UNAUTHORIZED", httpStatus: 401 },
      message: "Iniciá sesión para gestionar canales.",
    });
  });

  it("passes validated channel fields and revalidates the list only after a successful write", async () => {
    const createTribeChannel = vi.fn<TrpcRequestContext["channels"]["createTribeChannel"]>(async () => ({
      status: "created",
      channel: { accessScope: "tribemates", emoji: input.emoji, id: NOTIFICATION_ID, name: input.name, slug: "novedades", sortOrder: 20 },
    }));
    const revalidateTribeRound = vi.fn();
    const { client } = setupRpc({
      channels: {
        createTribeChannel,
        updateTribeChannel: async () => ({ status: "forbidden" }),
        deleteTribeChannel: async () => ({ status: "last_channel" }),
      },
      revalidateTribeRound,
    });

    await expect(client.channels.create.mutate(input)).resolves.toMatchObject({
      status: "created",
      channel: { id: NOTIFICATION_ID },
    });
    expect(createTribeChannel).toHaveBeenCalledExactlyOnceWith(input);

    await expect(client.channels.remove.mutate({ tribeSlug, channelId: NOTIFICATION_ID })).resolves.toEqual({
      status: "last_channel",
      message: "La tribu necesita al menos un canal.",
    });
    expect(revalidateTribeRound).toHaveBeenCalledExactlyOnceWith(tribeSlug);
  });
});

describe("invitation editing RPC", () => {
  const input = { tribeSlug: "matematica-pro", invitationId: "22966030-ac82-4bca-b2a6-21631997c3fc" };

  it("passes the plan to the use case and sends the saved row", async () => {
    vi.stubEnv("BETTER_AUTH_URL", "https://tutribu.example.test");
    const updatedInvitation = {
      campaignName: null,
      channel: null,
      createdAt: "2026-12-07T01:00:00Z",
      createdByName: null,
      id: input.invitationId,
      invitationUrl: null,
      referrerHandle: null,
      subscriptionAssociation: { type: "free" as const },
    };
    const updateTribeInvitationSubscriptionAssociation = vi.fn<
      TrpcRequestContext["tribes"]["updateTribeInvitationSubscriptionAssociation"]
    >(async () => ({ invitation: updatedInvitation, status: "updated" }));
    const { client } = setupRpc({ tribes: { updateTribeInvitationSubscriptionAssociation } });

    await expect(client.invitations.editPlan.mutate({
      ...input,
      subscriptionAssociation: { type: "free" },
    })).resolves.toEqual({ invitation: updatedInvitation, message: "Plan asociado actualizado." });
    expect(updateTribeInvitationSubscriptionAssociation).toHaveBeenCalledExactlyOnceWith({
      ...input,
      baseUrl: "https://tutribu.example.test",
      subscriptionAssociation: { type: "free" },
    });
  });

  it("keeps a rejected edit's domain reason in the server diagnostic chain", async () => {
    vi.stubEnv("BETTER_AUTH_URL", "https://tutribu.example.test");
    const { client, observeFailure } = setupRpc({
      tribes: { updateTribeInvitationSubscriptionAssociation: async () => ({ status: "invalid" }) },
    });

    await expect(client.invitations.editPlan.mutate({
      ...input,
      subscriptionAssociation: { type: "current" },
    })).rejects.toMatchObject({
      data: { code: "BAD_REQUEST", httpStatus: 400 },
      message: "El plan elegido no es válido para esta invitación. Refrescá y volvé a intentar.",
    });
    expect(observeFailure).toHaveBeenCalledWith(expect.arrayContaining([
      { name: "InvitationEditError", code: "invalid" },
    ]));
  });

  it("rejects incomplete referral metadata before the write", async () => {
    const updateTribeInvitationReferralMetadata = vi.fn<
      TrpcRequestContext["tribes"]["updateTribeInvitationReferralMetadata"]
    >(async () => ({ status: "invalid" }));
    const { client } = setupRpc({ tribes: { updateTribeInvitationReferralMetadata } });
    const incompleteDraft = { ...input, campaignName: "Mayo", channel: null };

    await expect(client.invitations.editReferral.mutate(
      incompleteDraft as Parameters<typeof client.invitations.editReferral.mutate>[0]
    )).rejects.toMatchObject({
      data: { code: "BAD_REQUEST", httpStatus: 400 },
      message: "Revisá el canal, la campaña y el referente antes de guardar.",
    });
    expect(updateTribeInvitationReferralMetadata).not.toHaveBeenCalled();
  });
});

describe("Mercado Pago account alias RPC", () => {
  const input = {
    accountLabel: "Cuenta de cursos",
    paymentIntegrationId: "64d5f1f8-fb4f-4a64-bd12-1d5d1978af52",
    tribeSlug: "matematica-pro",
  };

  it("confirms the saved label without returning provider account data", async () => {
    const updateTribePaymentIntegrationAccountLabel = vi.fn<
      TrpcRequestContext["subscriptions"]["updateTribePaymentIntegrationAccountLabel"]
    >(async () => ({
      status: "updated",
      account: {
        accountLabel: input.accountLabel,
        id: input.paymentIntegrationId,
        providerAccountEmail: "cuenta@example.test",
        providerAccountId: "provider-account",
        status: "connected",
      },
    }));
    const { client } = setupRpc({ subscriptions: { updateTribePaymentIntegrationAccountLabel } });

    await expect(client.subscriptions.updateAccountLabel.mutate({
      ...input,
      accountLabel: "  Cuenta de cursos  ",
    })).resolves.toEqual({
      account: { accountLabel: input.accountLabel, id: input.paymentIntegrationId },
      message: "Alias actualizado.",
    });
    expect(updateTribePaymentIntegrationAccountLabel).toHaveBeenCalledExactlyOnceWith(input);
  });

  it("retains the domain reason of a denied update on the server", async () => {
    const { client, observeFailure } = setupRpc();

    await expect(client.subscriptions.updateAccountLabel.mutate(input)).rejects.toMatchObject({
      data: { code: "FORBIDDEN", httpStatus: 403 },
      message: "No tenés permisos para gestionar cuentas de Mercado Pago.",
    });
    expect(observeFailure).toHaveBeenCalledWith(expect.arrayContaining([
      { name: "AccountLabelUpdateError", code: "forbidden" },
    ]));
  });

  it("returns an error when the use case reports a save without the account", async () => {
    const { client, observeFailure } = setupRpc({
      subscriptions: { updateTribePaymentIntegrationAccountLabel: async () => ({ status: "updated" }) },
    });

    await expect(client.subscriptions.updateAccountLabel.mutate(input)).rejects.toMatchObject({
      data: { code: "INTERNAL_SERVER_ERROR", httpStatus: 500 },
      message: "No pudimos actualizar el alias. Intentá de nuevo.",
    });
    expect(observeFailure).toHaveBeenCalledWith(expect.arrayContaining([
      { name: "AccountLabelUpdateError", code: "account_label_confirmation_missing" },
    ]));
  });
});

describe("current subscription price RPC", () => {
  const input = { priceId: "925cbccd-c162-47eb-a95e-10c2bc1db42b", tribeSlug: "matematica-pro" };
  const savedPrice = {
    activeSubscribersCount: 12,
    amountCents: 500000,
    createdAt: "2026-05-06T12:00:00Z",
    currency: "ARS" as const,
    frequency: "monthly" as const,
    id: input.priceId,
    isCurrent: true,
    name: "Academia mensual",
    productKey: "academy" as const,
    status: "active" as const,
    trial: null,
  };

  it.each([
    { productKey: "academy" as const, invalidate: false },
    { productKey: "membership" as const, invalidate: true },
  ])("confirms the selected $productKey price and only invalidates Historia for membership", async ({ productKey, invalidate }) => {
    const makeTribeSubscriptionPriceCurrent = vi.fn<
      TrpcRequestContext["subscriptions"]["makeTribeSubscriptionPriceCurrent"]
    >(async () => ({ price: { ...savedPrice, productKey }, status: "current" }));
    const revalidateStoryAbout = vi.fn();
    const { client } = setupRpc({ revalidateStoryAbout, subscriptions: { makeTribeSubscriptionPriceCurrent } });

    await expect(client.subscriptions.selectCurrentPrice.mutate(input)).resolves.toEqual({
      message: "Precio marcado como actual.",
      price: { id: input.priceId, isCurrent: true, productKey },
    });
    expect(makeTribeSubscriptionPriceCurrent).toHaveBeenCalledExactlyOnceWith(input);
    expect(revalidateStoryAbout.mock.calls).toEqual(invalidate ? [[input.tribeSlug]] : []);
  });

  it("keeps the denied selection's outcome in the diagnostic cause", async () => {
    const { client, observeFailure } = setupRpc();

    await expect(client.subscriptions.selectCurrentPrice.mutate(input)).rejects.toMatchObject({
      data: { code: "FORBIDDEN", httpStatus: 403 },
      message: "No tenés permisos para gestionar precios.",
    });
    expect(observeFailure).toHaveBeenCalledWith(expect.arrayContaining([
      { name: "CurrentPriceSelectionError", code: "forbidden" },
    ]));
  });

  it("rejects a success result that does not confirm the price is current", async () => {
    const { client, observeFailure } = setupRpc({
      subscriptions: {
        makeTribeSubscriptionPriceCurrent: async () => ({
          price: { ...savedPrice, isCurrent: false },
          status: "current",
        }),
      },
    });

    await expect(client.subscriptions.selectCurrentPrice.mutate(input)).rejects.toMatchObject({
      data: { code: "INTERNAL_SERVER_ERROR", httpStatus: 500 },
    });
    expect(observeFailure).toHaveBeenCalledWith(expect.arrayContaining([
      { name: "CurrentPriceSelectionError", code: "current_price_confirmation_missing" },
    ]));
  });
});

describe("message deletion RPC", () => {
  const input = { messageId: "8843f987-9af1-42d8-927d-2dd00d0e7680", tribeSlug: "matematica-pro" };

  it("uses the session actor and returns the deleted message's identity", async () => {
    const deleteTribeMessage = vi.fn<TrpcRequestContext["messages"]["deleteTribeMessage"]>(
      async () => ({ status: "deleted" })
    );
    const revalidateTribeRound = vi.fn();
    const { client } = setupRpc({
      authenticatedMemberId: "signed-in-member",
      messages: { deleteTribeMessage },
      revalidateTribeRound,
    });

    await expect(client.messages.remove.mutate(input)).resolves.toEqual({
      message: "Mensaje eliminado.",
      messageId: input.messageId,
    });
    expect(deleteTribeMessage).toHaveBeenCalledExactlyOnceWith({ ...input, userId: "signed-in-member" });
    expect(revalidateTribeRound).toHaveBeenCalledExactlyOnceWith(input.tribeSlug);
  });

  it("keeps the domain rejection in diagnostics and skips cache invalidation", async () => {
    const revalidateTribeRound = vi.fn();
    const { client, observeFailure } = setupRpc({ revalidateTribeRound });

    await expect(client.messages.remove.mutate(input)).rejects.toMatchObject({
      data: { code: "FORBIDDEN", httpStatus: 403 },
      message: "No tenés permisos para eliminar este mensaje.",
    });
    expect(observeFailure).toHaveBeenCalledWith(expect.arrayContaining([
      { name: "TribeMessageDeletionError", code: "forbidden" },
    ]));
    expect(revalidateTribeRound).not.toHaveBeenCalled();
  });
});

describe("free membership entry RPC", () => {
  const tribeSlug = "matematica-pro";

  it("confirms the free choice and refreshes the public entry after saving", async () => {
    const setTribeFreeJoinAsCurrent = vi.fn<TrpcRequestContext["subscriptions"]["setTribeFreeJoinAsCurrent"]>(
      async () => ({ status: "current" })
    );
    const revalidateStoryAbout = vi.fn();
    const { client } = setupRpc({ revalidateStoryAbout, subscriptions: { setTribeFreeJoinAsCurrent } });

    await expect(client.subscriptions.selectFreeEntry.mutate({ tribeSlug })).resolves.toEqual({
      freeJoinIsCurrent: true,
      message: "Entrada gratis marcada como actual.",
    });
    expect(setTribeFreeJoinAsCurrent).toHaveBeenCalledExactlyOnceWith({ tribeSlug });
    expect(revalidateStoryAbout).toHaveBeenCalledExactlyOnceWith(tribeSlug);
  });

  it("confirms the open entry flag and refreshes the public entry after saving", async () => {
    const setTribeOpenFreeJoin = vi.fn<TrpcRequestContext["subscriptions"]["setTribeOpenFreeJoin"]>(
      async () => ({ status: "current" })
    );
    const revalidateStoryAbout = vi.fn();
    const { client } = setupRpc({ revalidateStoryAbout, subscriptions: { setTribeOpenFreeJoin } });

    await expect(client.subscriptions.setOpenFreeEntry.mutate({ tribeSlug, enabled: true })).resolves.toEqual({
      openFreeJoinEnabled: true,
      message: "La entrada abierta quedó activada.",
    });
    expect(setTribeOpenFreeJoin).toHaveBeenCalledExactlyOnceWith({ tribeSlug, enabled: true });
    expect(revalidateStoryAbout).toHaveBeenCalledExactlyOnceWith(tribeSlug);
  });

  it("preserves the refusal and skips public cache invalidation after rejection", async () => {
    const revalidateStoryAbout = vi.fn();
    const { client, observeFailure } = setupRpc({ revalidateStoryAbout });

    await expect(client.subscriptions.setOpenFreeEntry.mutate({
      tribeSlug,
      enabled: true,
    })).rejects.toMatchObject({
      data: { code: "FORBIDDEN", httpStatus: 403 },
      message: "Solo el líder puede cambiar cómo se une la gente.",
    });
    expect(observeFailure).toHaveBeenCalledWith(expect.arrayContaining([
      { name: "FreeEntryUpdateError", code: "forbidden" },
    ]));
    expect(revalidateStoryAbout).not.toHaveBeenCalled();
  });
});

describe("welcome link selection RPC", () => {
  const input = { tribeSlug: "matematica-pro", welcomeLinkId: "11111111-1111-4111-8111-111111111111" };

  it("confirms which welcome resource was recorded", async () => {
    const recordTribeWelcomeSelection = vi.fn<TrpcRequestContext["tribes"]["recordTribeWelcomeSelection"]>(
      async () => ({ status: "recorded" })
    );
    const { client } = setupRpc({ tribes: { recordTribeWelcomeSelection } });

    await expect(client.welcome.selectLink.mutate(input)).resolves.toEqual({
      message: "Elección registrada.",
      welcomeLinkId: input.welcomeLinkId,
    });
    expect(recordTribeWelcomeSelection).toHaveBeenCalledExactlyOnceWith(input);
  });

  it("returns a rejection and retains the reason when a resource was removed", async () => {
    const { client, observeFailure } = setupRpc({
      tribes: { recordTribeWelcomeSelection: async () => ({ status: "invalid_link" }) },
    });

    await expect(client.welcome.selectLink.mutate(input)).rejects.toMatchObject({
      data: { code: "NOT_FOUND", httpStatus: 404 },
      message: "Ese botón ya no está disponible. Pedile al líder que lo revise.",
    });
    expect(observeFailure).toHaveBeenCalledWith(expect.arrayContaining([
      { name: "WelcomeSelectionError", code: "invalid_link" },
    ]));
  });
});

describe("lesson comments RPC", () => {
  const input = { tribeSlug: "matematica-pro", lessonId: "3e5d4b7a-2d12-49b3-9d7e-8f14ca97108a" };
  const commentId = "fbc7c9a3-d267-4b67-8db6-7f5251dd78d2";
  const comment = {
    authorId: "signed-in-member",
    authorImageUrl: null,
    authorName: "Ana",
    canDelete: true,
    content: "Consulta",
    createdAt: "2026-07-12T10:00:00Z",
    id: commentId,
    lessonId: input.lessonId,
  };

  it("sends the confirmed comment and only accepts the trimmed draft", async () => {
    const createLessonComment = vi.fn<TrpcRequestContext["courses"]["createLessonComment"]>(
      async () => ({ comment, status: "created" })
    );
    const { client } = setupRpc({ courses: { createLessonComment } });

    await expect(client.courses.comments.create.mutate({
      ...input,
      content: "  Consulta  ",
    })).resolves.toEqual({ comment, message: "Comentario publicado." });
    expect(createLessonComment).toHaveBeenCalledExactlyOnceWith({ ...input, content: "Consulta" });
  });

  it("rejects an inaccessible thread and keeps the denial as a typed cause", async () => {
    const { client, observeFailure } = setupRpc();

    await expect(client.courses.comments.list.query(input)).rejects.toMatchObject({
      data: { code: "FORBIDDEN", httpStatus: 403 },
    });
    expect(observeFailure).toHaveBeenCalledWith(expect.arrayContaining([
      { name: "LessonCommentError", code: "forbidden" },
    ]));
  });

  it("confirms removal with the requested comment identity", async () => {
    const deleteLessonComment = vi.fn<TrpcRequestContext["courses"]["deleteLessonComment"]>(
      async () => ({ status: "deleted" })
    );
    const { client } = setupRpc({ courses: { deleteLessonComment } });

    await expect(client.courses.comments.remove.mutate({ tribeSlug: input.tribeSlug, commentId })).resolves.toEqual({
      commentId,
      message: "Comentario eliminado.",
    });
    expect(deleteLessonComment).toHaveBeenCalledExactlyOnceWith({ tribeSlug: input.tribeSlug, commentId });
  });
});

describe("lesson completion RPC", () => {
  const input = {
    completed: true,
    lessonId: "a370d205-582f-4f8d-812c-f4a5556aeda4",
    tribeSlug: "matematica-pro",
  };

  it("returns the stored completion state, even when it differs from the request", async () => {
    const setLessonCompletion = vi.fn<TrpcRequestContext["courses"]["setLessonCompletion"]>(
      async () => ({ status: "uncompleted" })
    );
    const { client } = setupRpc({ courses: { setLessonCompletion } });

    await expect(client.courses.setLessonCompletion.mutate(input)).resolves.toEqual({
      completed: false,
      lessonId: input.lessonId,
      message: "Progreso guardado.",
    });
    expect(setLessonCompletion).toHaveBeenCalledExactlyOnceWith(input);
  });

  it("keeps the reason for denied progress updates in server diagnostics", async () => {
    const { client, observeFailure } = setupRpc();

    await expect(client.courses.setLessonCompletion.mutate(input)).rejects.toMatchObject({
      data: { code: "FORBIDDEN", httpStatus: 403 },
      message: "No podés actualizar el progreso de esta lección.",
    });
    expect(observeFailure).toHaveBeenCalledWith(expect.arrayContaining([
      { name: "LessonCompletionError", code: "forbidden" },
    ]));
  });
});
