import { vi, describe, it, expect, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "@golfo/ui";

import { TribeWelcomeDisplay } from "@/components/tribes/tribe-welcome-display";
import { TRIBE_WELCOME_LINK_TYPE } from "@/src/modules/tribes/constants/tribe-welcome";
import type * as GolfoUiModule from "@golfo/ui";

// Preserve the existing Sonner double to isolate its timers and global notification store.
vi.mock("@golfo/ui", async () => ({
  ...await vi.importActual<typeof GolfoUiModule>("@golfo/ui"),
  toast: {
    error: vi.fn(),
  },
}));

const fetchMock = vi.fn();
const WELCOME_LINK_ID = "11111111-1111-4111-8111-111111111111";

function buildWelcome() {
  return {
    links: [
      {
        badgeLabel: "Soporte",
        description: null,
        id: WELCOME_LINK_ID,
        isActive: true,
        label: "Soporte",
        message: null,
        phoneNumber: null,
        sortOrder: 1,
        type: TRIBE_WELCOME_LINK_TYPE.customButton,
        url: "https://soporte.example.com",
      },
    ],
    linksHeading: "Recursos para empezar",
    rules: [],
    selectionModalBenefit: null,
    selectionModalDescription:
      "Tocá la opción que más te sirva. Con cualquiera obtenés acceso a los recursos del grupo. Si necesitás más tiempo, podés cerrar y volver más tarde.",
    selectionModalTitle: "Elegí cómo querés empezar",
    welcomeMessage: "Hola",
  };
}

describe("TribeWelcomeDisplay", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    global.fetch = fetchMock;
    fetchMock.mockImplementation(async () => Response.json({
      result: { data: { message: "Elección registrada.", welcomeLinkId: WELCOME_LINK_ID } },
    }));
  });

  it("renders plain anchors and does not record selections when tribeSlug is omitted", async () => {
    const user = userEvent.setup();

    render(<TribeWelcomeDisplay welcome={buildWelcome()} />);

    const anchor = screen.getByRole("link", { name: /Soporte/ });

    expect(anchor).toHaveAttribute("href", "https://soporte.example.com");

    await user.click(anchor);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("records a selection per click and navigates the pre-opened window to the link destination", async () => {
    const user = userEvent.setup();
    const openedWindow = {
      close: vi.fn(),
      location: {
        href: "about:blank",
      },
      opener: window,
    };
    const openMock = vi.fn(() => openedWindow);

    Object.defineProperty(window, "open", {
      configurable: true,
      value: openMock,
    });

    render(
      <TribeWelcomeDisplay
        tribeSlug="matematica-pro"
        welcome={buildWelcome()}
      />
    );

    const trigger = screen.getByRole("button", { name: /Soporte/ });

    await user.click(trigger);

    expect(openMock).toHaveBeenCalledWith("about:blank", "_blank");
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/trpc/welcome.selectLink",
      expect.objectContaining({
        body: JSON.stringify({ tribeSlug: "matematica-pro", welcomeLinkId: WELCOME_LINK_ID }),
        method: "POST",
      })
    );
    await waitFor(() => {
      expect(openedWindow.location.href).toBe("https://soporte.example.com");
    });

    await user.click(trigger);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
    expect(toast.error).not.toHaveBeenCalled();
  });

  it.each([
    { succeeds: false, message: "Algo falló" },
    { succeeds: true, message: "No pudimos confirmar tu elección. Probá de nuevo." },
  ])("keeps the destination closed if there is no confirmed selection ($succeeds)", async ({ succeeds, message }) => {
    const user = userEvent.setup();
    const openedWindow = {
      close: vi.fn(),
      location: {
        href: "about:blank",
      },
      opener: window,
    };
    const openMock = vi.fn(() => openedWindow);

    Object.defineProperty(window, "open", {
      configurable: true,
      value: openMock,
    });
    fetchMock.mockResolvedValueOnce(
      succeeds
        ? Response.json({ result: { data: {} } })
        : Response.json({
          error: { code: -32600, message, data: { code: "BAD_REQUEST", httpStatus: 400 } },
        }, { status: 400 })
    );

    render(
      <TribeWelcomeDisplay
        tribeSlug="matematica-pro"
        welcome={buildWelcome()}
      />
    );

    await user.click(screen.getByRole("button", { name: /Soporte/ }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(message);
    });
    expect(openedWindow.close).toHaveBeenCalled();
    expect(openedWindow.location.href).toBe("about:blank");
  });

  it("marks only the chosen resource as busy and locks the others while its selection is recorded", async () => {
    const user = userEvent.setup();
    const welcome = buildWelcome();
    const openedWindow = {
      close: vi.fn(),
      location: { href: "about:blank" },
      opener: window,
    };

    Object.defineProperty(window, "open", {
      configurable: true,
      value: vi.fn(() => openedWindow),
    });
    fetchMock.mockReturnValue(new Promise(() => undefined));

    render(
      <TribeWelcomeDisplay
        tribeSlug="matematica-pro"
        welcome={{
          ...welcome,
          links: [
            { ...welcome.links[0], description: "Escribinos cuando quieras" },
            {
              ...welcome.links[0],
              id: "33333333-3333-4333-8333-333333333333",
              label: "Canal",
            },
          ],
        }}
      />
    );

    const supportButton = screen.getByRole("button", { name: /Soporte/ });
    const channelButton = screen.getByRole("button", { name: /Canal/ });

    // The description renders as phrasing content, valid inside a <button>.
    expect(supportButton).toHaveTextContent("Escribinos cuando quieras");
    expect(supportButton.querySelector("p")).toBeNull();

    await user.click(supportButton);

    expect(supportButton).toHaveAttribute("aria-busy", "true");
    expect(supportButton).toBeDisabled();
    expect(channelButton).not.toHaveAttribute("aria-busy");
    expect(channelButton).toBeDisabled();
  });
});
