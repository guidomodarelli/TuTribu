import { vi, describe, it, expect, beforeEach, type Mock } from "vitest";
import { render, screen } from "@testing-library/react";
import { createHash } from "crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import TribeInvitationPage, {
  acceptInvitationAction,
  startInvitationSubscriptionAction,
} from "@/app/(platform)/[slug]/invitar/[token]/page";
import { createRequestModules } from "@/src/modules/setup";

const mockGetSession = vi.fn();
const getAuthenticatedMember = vi.fn();
const acceptTribeInvitation = vi.fn();
const getTribeInvitationSubscriptionOffer = vi.fn();
const startTribeMemberSubscription = vi.fn();

function hashInvitationToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
}));

vi.mock("@/src/modules/setup", () => ({
  createRequestModules: vi.fn(),
}));

vi.mock(
  "@/src/modules/auth/infrastructure/better-auth/server-auth-context",
  () => ({
    getServerBetterAuthSession: (...args: unknown[]) => mockGetSession(...args),
  })
);

function buildPageProps() {
  return {
    params: Promise.resolve({
      slug: "matematica-pro",
      token: "invitation-token",
    }),
  };
}

function buildPagePropsWithStatus(status: string) {
  return {
    ...buildPageProps(),
    searchParams: Promise.resolve({
      status,
    }),
  };
}

describe("TribeInvitationPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetSession.mockResolvedValue({
      user: {
        id: "member-1",
      },
    });
    getAuthenticatedMember.mockResolvedValue({
      avatarFallback: "GH",
      email: "member@example.com",
      id: "member-1",
      image: null,
      name: "Grace Hopper",
      role: "tribemate",
    });
    acceptTribeInvitation.mockResolvedValue({
      status: "accepted" as const,
    });
    (createRequestModules as Mock).mockResolvedValue({
      auth: {
        useCases: {
          getAuthenticatedMember,
        },
      },
      tribes: {
        useCases: {
          acceptTribeInvitation,
          getTribeInvitationSubscriptionOffer,
        },
      },
      subscriptions: {
        useCases: {
          startTribeMemberSubscription,
        },
      },
    });
    getTribeInvitationSubscriptionOffer.mockResolvedValue({
      price: {
        amountCents: 500000,
        currency: "ARS",
        frequency: "monthly",
        name: "Plan mensual",
      },
      status: "available" as const,
    });
  });

  it("redirects unauthenticated visitors to sign in with the invitation callback", async () => {
    getAuthenticatedMember.mockResolvedValue(null);
    (redirect as unknown as Mock).mockImplementation(function () {
      throw new Error("NEXT_REDIRECT");
    });

    await expect(TribeInvitationPage(buildPageProps())).rejects.toThrow("NEXT_REDIRECT");

    expect(redirect).toHaveBeenCalledWith(
      "/auth/signin?callbackUrl=%2Fmatematica-pro%2Finvitar%2Finvitation-token"
    );
    expect(acceptTribeInvitation).not.toHaveBeenCalled();
  });

  it("shows the subscription plan directly on first load for a paid tribe", async () => {
    render(await TribeInvitationPage(buildPageProps()));

    expect(
      screen.getByRole("heading", { name: "Completá tu suscripción" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Continuar con el pago" })
    ).toBeInTheDocument();
    expect(screen.getByText("Plan mensual")).toBeInTheDocument();
    expect(getTribeInvitationSubscriptionOffer).toHaveBeenCalledWith({
      token: "invitation-token",
      tribeSlug: "matematica-pro",
    });
    expect(acceptTribeInvitation).not.toHaveBeenCalled();
    expect(startTribeMemberSubscription).not.toHaveBeenCalled();
  });

  it("shows a simple join confirmation for a free tribe", async () => {
    getTribeInvitationSubscriptionOffer.mockResolvedValue({
      status: "unavailable" as const,
    });

    render(await TribeInvitationPage(buildPageProps()));

    expect(
      screen.getByRole("heading", { name: "Sumarte a esta tribu" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Comenzar" })
    ).toBeInTheDocument();
    expect(acceptTribeInvitation).not.toHaveBeenCalled();
  });

  it("renders the subscription payment form when the invitation requires a subscription", async () => {
    render(await TribeInvitationPage(buildPagePropsWithStatus("subscription_required")));

    expect(
      screen.getByRole("heading", { name: "Completá tu suscripción" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Continuar con el pago" })
    ).toBeInTheDocument();
    expect(screen.getByText("Plan mensual")).toBeInTheDocument();
    expect(screen.getByText("Precio mensual")).toBeInTheDocument();
    expect(screen.getByText(/5\.000/)).toBeInTheDocument();
    expect(screen.getByText("Estado: disponible")).toBeInTheDocument();
    expect(getTribeInvitationSubscriptionOffer).toHaveBeenCalledWith({
      token: "invitation-token",
      tribeSlug: "matematica-pro",
    });
    expect(acceptTribeInvitation).not.toHaveBeenCalled();
    expect(startTribeMemberSubscription).not.toHaveBeenCalled();
  });

  it("accepts a valid invitation from the POST action and redirects to the tribe", async () => {
    (redirect as unknown as Mock).mockImplementation(function () {
      throw new Error("NEXT_REDIRECT");
    });

    await expect(
      acceptInvitationAction({
        slug: "matematica-pro",
        token: "invitation-token",
      })
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(acceptTribeInvitation).toHaveBeenCalledWith({
      token: "invitation-token",
      tribeSlug: "matematica-pro",
    });
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
    expect(redirect).toHaveBeenCalledWith("/matematica-pro/bienvenida");
  });

  it("sends a classic invitation to an academy without admission control to its academy home", async () => {
    acceptTribeInvitation.mockResolvedValue({ status: "academy_join_available" as const });
    (redirect as unknown as Mock).mockImplementation(function () {
      throw new Error("NEXT_REDIRECT");
    });

    await expect(acceptInvitationAction({ slug: "matematica-pro", token: "invitation-token" })).rejects.toThrow("NEXT_REDIRECT");

    expect(redirect).toHaveBeenCalledWith("/matematica-pro/academia");
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("renders a safe Spanish message for blocked members", async () => {
    render(await TribeInvitationPage(buildPagePropsWithStatus("blocked")));

    expect(
      screen.getByRole("heading", { name: "No pudimos sumar tu cuenta" })
    ).toBeInTheDocument();
  });

  it("renders a safe Spanish message for revoked invitations", async () => {
    render(await TribeInvitationPage(buildPagePropsWithStatus("revoked")));

    expect(
      screen.getByRole("heading", { name: "Esta invitación no está disponible" })
    ).toBeInTheDocument();
  });

  it("redirects invalid acceptance action results back to a safe status page", async () => {
    acceptTribeInvitation.mockResolvedValue({
      status: "invalid" as const,
    });
    (redirect as unknown as Mock).mockImplementation(function () {
      throw new Error("NEXT_REDIRECT");
    });

    await expect(
      acceptInvitationAction({
        slug: "matematica-pro",
        token: "invitation-token",
      })
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(redirect).toHaveBeenCalledWith(
      "/matematica-pro/invitar/invitation-token?status=invalid"
    );
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("redirects payment start failures back to the tokenized invitation status page", async () => {
    startTribeMemberSubscription.mockResolvedValue({
      status: "payment_blocked" as const,
    });
    (redirect as unknown as Mock).mockImplementation(function () {
      throw new Error("NEXT_REDIRECT");
    });

    await expect(
      startInvitationSubscriptionAction({
        slug: "matematica-pro",
        token: "invitation-token",
      })
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(startTribeMemberSubscription).toHaveBeenCalledWith({
      idempotencyKey: [
        "member-1",
        "matematica-pro",
        hashInvitationToken("invitation-token"),
      ].join(":"),
      invitationToken: "invitation-token",
      tribeSlug: "matematica-pro",
    });
    expect(redirect).toHaveBeenCalledWith(
      "/matematica-pro/invitar/invitation-token?status=payment_blocked"
    );
  });

  it("redirects subscription starts to the Mercado Pago plan checkout", async () => {
    startTribeMemberSubscription.mockResolvedValue({
      checkoutUrl:
        "https://www.mercadopago.com.ar/subscriptions/checkout?preapproval_plan_id=provider-plan-1",
      status: "pending" as const,
    });
    (redirect as unknown as Mock).mockImplementation(function () {
      throw new Error("NEXT_REDIRECT");
    });

    await expect(
      startInvitationSubscriptionAction({
        slug: "matematica-pro",
        token: "invitation-token",
      })
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(redirect).toHaveBeenCalledWith(
      "https://www.mercadopago.com.ar/subscriptions/checkout?preapproval_plan_id=provider-plan-1"
    );
  });

  it("returns to the invitation when the checkout destination is unusable", async () => {
    startTribeMemberSubscription.mockResolvedValue({
      checkoutUrl: "http://pagos.example.test/checkout",
      status: "pending" as const,
    });
    (redirect as unknown as Mock).mockImplementation(function () {
      throw new Error("NEXT_REDIRECT");
    });

    await expect(startInvitationSubscriptionAction({
      slug: "matematica-pro",
      token: "invitation-token",
    })).rejects.toThrow("NEXT_REDIRECT");

    expect(redirect).toHaveBeenCalledExactlyOnceWith(
      "/matematica-pro/invitar/invitation-token?status=payment_blocked"
    );
  });

  it("sends a member whose session was lost before starting the subscription back to the invitation after sign-in", async () => {
    mockGetSession.mockResolvedValue(null);
    (redirect as unknown as Mock).mockImplementation(function () {
      throw new Error("NEXT_REDIRECT");
    });

    await expect(
      startInvitationSubscriptionAction({
        slug: "matematica-pro",
        token: "invitation-token",
      })
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(redirect).toHaveBeenCalledWith(
      "/auth/signin?callbackUrl=%2Fmatematica-pro%2Finvitar%2Finvitation-token"
    );
    expect(startTribeMemberSubscription).not.toHaveBeenCalled();
  });

  it("redirects unexpected payment start errors to a safe status page", async () => {
    startTribeMemberSubscription.mockRejectedValue(new Error("provider timeout"));
    (redirect as unknown as Mock).mockImplementation(function () {
      throw new Error("NEXT_REDIRECT");
    });

    await expect(
      startInvitationSubscriptionAction({
        slug: "matematica-pro",
        token: "invitation-token",
      })
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(redirect).toHaveBeenCalledWith(
      "/matematica-pro/invitar/invitation-token?status=payment_blocked"
    );
  });

  it("renders an already-subscribed status with a link back to the tribe", async () => {
    render(await TribeInvitationPage(buildPagePropsWithStatus("already_subscribed")));

    expect(
      screen.getByRole("heading", { name: "Ya estás suscripto a esta tribu" })
    ).toBeInTheDocument();
    const tribeLink = screen.getByRole("link", { name: "Ir a la tribu" });

    expect(tribeLink).toBeInTheDocument();
    expect(tribeLink).toHaveAttribute("href", "/matematica-pro");
  });

  it("renders a safe Spanish message when payment cannot start", async () => {
    render(await TribeInvitationPage(buildPagePropsWithStatus("missing_current_price")));

    expect(
      screen.getByRole("heading", { name: "No pudimos iniciar el pago" })
    ).toBeInTheDocument();
  });
});
