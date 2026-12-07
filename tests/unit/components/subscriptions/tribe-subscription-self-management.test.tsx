import { vi, describe, it, expect, afterEach, type Mock } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { TribeSubscriptionSelfManagement } from "@/components/subscriptions/tribe-subscription-self-management";
import { TRIBE_MEMBER_SUBSCRIPTION_STATUS } from "@/src/modules/subscriptions/constants/subscriptions";
import type * as GolfoUiModule from "@golfo/ui";

// Preserve the existing Sonner double to isolate its timers and global notification store.
vi.mock("@golfo/ui", async () => ({
  ...await vi.importActual<typeof GolfoUiModule>("@golfo/ui"),
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

describe("TribeSubscriptionSelfManagement", () => {
  const previousFetch = global.fetch;

  afterEach(() => {
    global.fetch = previousFetch;
    vi.clearAllMocks();
  });

  it("requires confirmation before canceling the member subscription", async () => {
    const user = userEvent.setup();
    global.fetch = vi.fn(async () => Response.json({
      message: "Cancelamos tu suscripción.",
      status: "canceled",
    }));

    render(
      <TribeSubscriptionSelfManagement
        subscriptionStatus={TRIBE_MEMBER_SUBSCRIPTION_STATUS.active}
        tribeSlug="matematica-pro"
      />
    );

    expect(screen.getByText("Estado: activa")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Cancelar suscripción" }));

    expect(global.fetch).not.toHaveBeenCalled();
    expect(
      screen.getByText(
        "Confirmá la cancelación para detener el cobro recurrente en Mercado Pago."
      )
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Confirmar cancelación" }));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "/api/tribes/matematica-pro/subscriptions/current",
        expect.objectContaining({
          method: "DELETE",
        })
      );
      expect(screen.getByText("Suscripción cancelada")).toBeInTheDocument();
    });
    expect(await screen.findByText("Estado: cancelada")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByText("Estado: activa")).not.toBeInTheDocument()
    );
    expect(
      screen.queryByRole("button", { name: /cancelación|Cancelar suscripción/ })
    ).not.toBeInTheDocument();
  });

  it("keeps the subscription visible if the cancellation is not confirmed", async () => {
    const user = userEvent.setup();
    global.fetch = vi.fn(async () => Response.json({ message: "Cancelación recibida." }));

    render(
      <TribeSubscriptionSelfManagement
        subscriptionStatus={TRIBE_MEMBER_SUBSCRIPTION_STATUS.active}
        tribeSlug="matematica-pro"
      />
    );

    await user.click(screen.getByRole("button", { name: "Cancelar suscripción" }));
    await user.click(screen.getByRole("button", { name: "Confirmar cancelación" }));

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(
      "No pudimos confirmar la cancelación. Actualizá la pantalla para comprobar el estado."
    ));
    expect(screen.getByText("Estado: activa")).toBeInTheDocument();
    expect(screen.queryByText("Suscripción cancelada")).not.toBeInTheDocument();
  });

  it("lets the member back out of the cancellation without calling the API", async () => {
    const user = userEvent.setup();
    global.fetch = vi.fn() as Mock;

    render(
      <TribeSubscriptionSelfManagement
        subscriptionStatus={TRIBE_MEMBER_SUBSCRIPTION_STATUS.active}
        tribeSlug="matematica-pro"
      />
    );

    await user.click(screen.getByRole("button", { name: "Cancelar suscripción" }));
    await user.click(screen.getByRole("button", { name: "Mantener suscripción" }));

    expect(global.fetch).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Cancelar suscripción" })
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("status")).toBeEmptyDOMElement());
  });

  it("keeps the confirmation available and shows the safe error when cancellation fails", async () => {
    const user = userEvent.setup();
    global.fetch = vi.fn(async () => ({
      json: async () => ({}),
      ok: false,
    })) as Mock;

    render(
      <TribeSubscriptionSelfManagement
        subscriptionStatus={TRIBE_MEMBER_SUBSCRIPTION_STATUS.active}
        tribeSlug="matematica-pro"
      />
    );

    await user.click(screen.getByRole("button", { name: "Cancelar suscripción" }));
    await user.click(screen.getByRole("button", { name: "Confirmar cancelación" }));

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        /^No pudimos cancelar la suscripción. Intentá de nuevo.$/
      )
    );
    expect(
      screen.getByRole("button", { name: "Confirmar cancelación" })
    ).toBeEnabled();
    expect(screen.getByText("Estado: activa")).toBeInTheDocument();
  });
});
