import { vi, describe, it, expect, beforeEach, type Mock } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import { toast } from "@golfo/ui";
import userEvent from "@testing-library/user-event";
import type { PickerProps, EmojiClickData } from "emoji-picker-react";

import { TribeChannelManagement } from "@/components/tribe-round/tribe-channel-management";
import type * as GolfoUiModule from "@golfo/ui";

type MockEmojiPickerProps = Pick<
  PickerProps,
  | "autoFocusSearch"
  | "customEmojis"
  | "defaultSkinTone"
  | "emojiStyle"
  | "lazyLoadEmojis"
  | "onEmojiClick"
  | "previewConfig"
  | "searchDisabled"
  | "skinTonePickerLocation"
  | "skinTonesDisabled"
  | "suggestedEmojisMode"
  | "theme"
>;

function mockEmojiPicker({
  autoFocusSearch,
  customEmojis,
  defaultSkinTone,
  emojiStyle,
  lazyLoadEmojis,
  onEmojiClick,
  previewConfig,
  searchDisabled,
  skinTonePickerLocation,
  skinTonesDisabled,
  suggestedEmojisMode,
  theme,
}: MockEmojiPickerProps) {
  return (
    <button
      data-auto-focus-search={String(autoFocusSearch)}
      data-custom-emojis-count={String(customEmojis?.length ?? 0)}
      data-default-skin-tone={defaultSkinTone}
      data-emoji-style={emojiStyle}
      data-lazy-load-emojis={String(lazyLoadEmojis)}
      data-search-disabled={String(searchDisabled)}
      data-show-preview={String(previewConfig?.showPreview)}
      data-skin-tone-location={skinTonePickerLocation}
      data-skin-tones-disabled={String(skinTonesDisabled)}
      data-suggestions-mode={suggestedEmojisMode}
      data-theme={theme}
      type="button"
      onClick={(event) => {
        onEmojiClick?.({ emoji: "⭐" } as EmojiClickData, event.nativeEvent);
      }}
    >
      Elegir estrella
    </button>
  );
}

vi.mock("emoji-picker-react", () => ({
  __esModule: true,
  EmojiStyle: {
    APPLE: "apple",
    NATIVE: "native",
  },
  SkinTonePickerLocation: {
    SEARCH: "SEARCH",
  },
  SkinTones: {
    NEUTRAL: "neutral",
  },
  SuggestionMode: {
    RECENT: "recent",
  },
  Theme: {
    AUTO: "auto",
    DARK: "dark",
    LIGHT: "light",
  },
  default: mockEmojiPicker,
}));

// Preserve the existing Sonner double to isolate its timers and global notification store.
vi.mock("@golfo/ui", async () => ({
  ...await vi.importActual<typeof GolfoUiModule>("@golfo/ui"),
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

const channels = [
  {
    accessScope: "tribemates" as const,
    emoji: "🔥",
    id: "channel-ronda",
    name: "Ronda",
    slug: "ronda",
    sortOrder: 10,
  },
  {
    accessScope: "tribemates" as const,
    emoji: "📚",
    id: "channel-resources",
    name: "Recursos",
    slug: "recursos",
    sortOrder: 20,
  },
];

function rpcSuccess(data: unknown): Response {
  return Response.json({ result: { data } });
}

function getChannelItem(channelName: string): HTMLElement {
  const channelList = screen.getByRole("list", {
    name: "Canales configurados",
  });

  return within(channelList).getByDisplayValue(channelName).closest("li") as HTMLElement;
}

function getCreateForm(): HTMLElement {
  return screen
    .getByRole("button", { name: "Crear canal" })
    .closest("form") as HTMLElement;
}

describe("TribeChannelManagement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    global.fetch = vi.fn();
  });

  it("renders the page heading, the create form and one row per channel with its actions", () => {
    render(
      <TribeChannelManagement
        channels={channels}
        tribeSlug="matematica-pro"
      />
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "Canales" })
    ).toBeInTheDocument();
    const createChannelButton = screen.getByRole("button", {
      name: "Crear canal",
    });

    expect(createChannelButton).toHaveClass("TribeChannelManagement__createButton");
    expect(createChannelButton).toHaveAttribute("type", "submit");

    const channelList = screen.getByRole("list", {
      name: "Canales configurados",
    });
    const rondaChannelItem = getChannelItem("Ronda");

    expect(channelList).toHaveClass("TribeChannelManagement__list");
    expect(within(channelList).getAllByRole("listitem")).toHaveLength(2);
    expect(rondaChannelItem).toHaveClass("TribeChannelManagement__item");
    expect(
      within(rondaChannelItem).getByRole("group", {
        name: "Acciones de Ronda",
      })
    ).toHaveClass("TribeChannelManagement__actions");
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  it("shows an action-oriented empty state when there are no channels", () => {
    render(<TribeChannelManagement channels={[]} tribeSlug="matematica-pro" />);

    expect(
      screen.getByText("Todavía no hay canales configurados.")
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("list", { name: "Canales configurados" })
    ).not.toBeInTheDocument();
  });

  it("shows the selected channel emoji only once in the picker trigger", () => {
    render(
      <TribeChannelManagement
        channels={channels}
        tribeSlug="matematica-pro"
      />
    );

    const emojiTrigger = within(getChannelItem("Ronda")).getByRole("button", {
      name: "Elegir ícono",
    });
    const selectedEmojiMatches = emojiTrigger.textContent.match(/🔥/gu) ?? [];

    expect(selectedEmojiMatches).toHaveLength(1);
  });

  it("creates a channel only after selecting an emoji from the picker", async () => {
    (global.fetch as Mock).mockResolvedValueOnce(rpcSuccess({
        channel: {
          accessScope: "tribemates",
          emoji: "⭐",
          id: "channel-news",
          name: "Novedades",
          slug: "novedades",
          sortOrder: 30,
        },
        message: "Canal creado.", status: "created",
      }));

    const user = userEvent.setup();

    render(
      <TribeChannelManagement
        channels={channels}
        tribeSlug="matematica-pro"
      />
    );

    const createButton = screen.getByRole("button", { name: "Crear canal" });
    const createForm = getCreateForm();

    expect(createButton).toBeDisabled();
    expect(
      within(createForm).queryByRole("textbox", { name: "Ícono" })
    ).not.toBeInTheDocument();

    await user.type(
      within(createForm).getByRole("textbox", { name: "Nombre" }),
      "Novedades"
    );
    expect(createButton).toBeDisabled();

    await user.click(
      within(createForm).getByRole("button", { name: "Elegir ícono" })
    );
    await user.click(screen.getByRole("button", { name: "Elegir estrella" }));
    await user.click(createButton);

    expect(global.fetch).toHaveBeenCalledWith(
      "/api/trpc/channels.create",
      expect.objectContaining({
        body: JSON.stringify({
          tribeSlug: "matematica-pro",
          emoji: "⭐",
          name: "Novedades",
        }),
        method: "POST",
      })
    );
    expect(await screen.findByDisplayValue("Novedades")).toBeInTheDocument();
    expect(
      within(getCreateForm()).getByRole("textbox", { name: "Nombre" })
    ).toHaveValue("");
  });

  it("shows the 30 character name limit while creating and editing channels", () => {
    render(
      <TribeChannelManagement
        channels={channels}
        tribeSlug="matematica-pro"
      />
    );

    expect(
      within(getCreateForm()).getByRole("textbox", { name: "Nombre" })
    ).toHaveAttribute("maxlength", "30");
    expect(
      within(getChannelItem("Ronda")).getByRole("textbox", { name: "Nombre" })
    ).toHaveAttribute("maxlength", "30");
    expect(
      within(getCreateForm()).getByRole("textbox", { name: "Nombre" })
    ).toHaveAccessibleDescription("Máximo 30 caracteres.");
  });

  it("keeps Guardar disabled until the channel is edited", async () => {
    const user = userEvent.setup();

    render(
      <TribeChannelManagement
        channels={channels}
        tribeSlug="matematica-pro"
      />
    );

    const rondaChannelItem = getChannelItem("Ronda");
    const saveButton = within(rondaChannelItem).getByRole("button", {
      name: "Guardar",
    });

    expect(saveButton).toBeDisabled();
    expect(
      within(rondaChannelItem).queryByText("Cambios sin guardar")
    ).not.toBeInTheDocument();

    await user.type(
      within(rondaChannelItem).getByRole("textbox", { name: "Nombre" }),
      " general"
    );

    expect(saveButton).toBeEnabled();
    expect(
      within(rondaChannelItem).getByText("Cambios sin guardar")
    ).toBeInTheDocument();
  });

  it("prevents saving an edited channel with a name over 30 characters", async () => {
    const user = userEvent.setup();

    render(
      <TribeChannelManagement
        channels={[
          {
            ...channels[0],
            name: "Canal con nombre demasiado largo",
          },
          channels[1],
        ]}
        tribeSlug="matematica-pro"
      />
    );

    const longNameChannelItem = getChannelItem("Canal con nombre demasiado largo");

    const longNameInput = within(longNameChannelItem).getByRole("textbox", {
      name: "Nombre",
    });

    expect(longNameInput).toHaveAttribute("aria-invalid", "true");
    expect(longNameInput).toHaveAccessibleDescription(
      "Usá 30 caracteres o menos."
    );
    expect(within(longNameChannelItem).getByRole("alert")).toBeVisible();
    expect(
      within(longNameChannelItem).getByRole("button", { name: "Guardar" })
    ).toBeDisabled();

    await user.click(
      within(longNameChannelItem).getByRole("button", { name: "Guardar" })
    );

    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("updates a channel emoji selected from the picker", async () => {
    (global.fetch as Mock).mockResolvedValueOnce(rpcSuccess({
        channel: {
          ...channels[0],
          emoji: "⭐",
        },
        message: "Canal actualizado.", status: "updated",
      }));

    const user = userEvent.setup();

    render(
      <TribeChannelManagement
        channels={channels}
        tribeSlug="matematica-pro"
      />
    );

    const rondaChannelItem = getChannelItem("Ronda");

    await user.click(
      within(rondaChannelItem).getByRole("button", { name: "Elegir ícono" })
    );
    await user.click(screen.getByRole("button", { name: "Elegir estrella" }));
    await user.click(
      within(rondaChannelItem).getByRole("button", { name: "Guardar" })
    );

    expect(global.fetch).toHaveBeenCalledWith(
      "/api/trpc/channels.update",
      expect.objectContaining({
        body: JSON.stringify({
          tribeSlug: "matematica-pro",
          channelId: "channel-ronda",
          emoji: "⭐",
          name: "Ronda",
          sortOrder: 10,
        }),
        method: "POST",
      })
    );
    await waitFor(() => {
      expect(
        within(getChannelItem("Ronda")).getByRole("button", { name: "Guardar" })
      ).toBeDisabled();
    });
  });

  it("asks for confirmation and a destination before deleting a channel with messages", async () => {
    (global.fetch as Mock).mockResolvedValueOnce(rpcSuccess({
        message: "Canal eliminado.", status: "deleted",
      }));

    const user = userEvent.setup();

    render(
      <TribeChannelManagement
        channels={channels}
        tribeSlug="matematica-pro"
      />
    );

    await user.click(
      within(getChannelItem("Recursos")).getByRole("button", {
        name: "Eliminar",
      })
    );

    expect(global.fetch).not.toHaveBeenCalled();
    expect(
      await screen.findByRole("heading", { name: "¿Eliminar el canal Recursos?" })
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("combobox", { name: "Mover mensajes a" })
    );
    await user.click(await screen.findByRole("option", { name: "🔥 Ronda" }));
    await user.click(screen.getByRole("button", { name: "Eliminar canal" }));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "/api/trpc/channels.remove",
        expect.objectContaining({
          body: JSON.stringify({ tribeSlug: "matematica-pro", channelId: "channel-resources", targetChannelId: "channel-ronda" }),
          method: "POST",
        })
      );
    });
    await waitFor(() => {
      expect(screen.queryByDisplayValue("Recursos")).not.toBeInTheDocument();
    });
  });

  it("requires at least one channel without sending a deletion the server rejects", async () => {
    (global.fetch as Mock).mockResolvedValueOnce(rpcSuccess({ message: "Canal eliminado.", status: "deleted" }));

    const user = userEvent.setup();
    render(<TribeChannelManagement channels={channels} tribeSlug="matematica-pro" />);

    await user.click(within(getChannelItem("Ronda")).getByRole("button", { name: "Eliminar" }));
    await user.click(await screen.findByRole("button", { name: "Eliminar canal" }));
    await waitFor(() => expect(screen.queryByDisplayValue("Ronda")).not.toBeInTheDocument());
    expect((global.fetch as Mock).mock.calls[0][1].body).toBe(
      JSON.stringify({ tribeSlug: "matematica-pro", channelId: "channel-ronda" })
    );

    await user.click(within(getChannelItem("Recursos")).getByRole("button", { name: "Eliminar" }));
    expect(screen.getByText("La tribu necesita al menos un canal.")).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Mover mensajes a" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Eliminar canal" })).toBeDisabled();
    expect(global.fetch).toHaveBeenCalledOnce();
  });

  it("preserves the draft instead of confirming a save without an updated channel", async () => {
    (global.fetch as Mock).mockResolvedValueOnce(rpcSuccess({ message: "Canal actualizado.", status: "updated" }));
    const user = userEvent.setup();
    render(<TribeChannelManagement channels={channels} tribeSlug="matematica-pro" />);

    const row = getChannelItem("Ronda");
    await user.type(within(row).getByRole("textbox", { name: "Nombre" }), " general");
    await user.click(within(row).getByRole("button", { name: "Guardar" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(
      "No pudimos confirmar el cambio en los canales. Actualizá la pantalla para comprobarlo."
    ));
    expect(toast.success).not.toHaveBeenCalled();
    expect(within(row).getByText("Cambios sin guardar")).toBeInTheDocument();
  });

  it("keeps the channel visible when deletion returns an unusable confirmation", async () => {
    (global.fetch as Mock).mockResolvedValueOnce(rpcSuccess({}));
    const user = userEvent.setup();
    render(<TribeChannelManagement channels={channels} tribeSlug="matematica-pro" />);

    await user.click(within(getChannelItem("Recursos")).getByRole("button", { name: "Eliminar" }));
    await user.click(await screen.findByRole("button", { name: "Eliminar canal" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(
      "No pudimos confirmar el cambio en los canales. Actualizá la pantalla para comprobarlo."
    ));
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue("Recursos")).toBeInTheDocument();
  });

  it("keeps a pending deletion locked while another channel finishes saving", async () => {
    let resolveSave: (response: unknown) => void = () => undefined;
    let resolveDelete: (response: unknown) => void = () => undefined;

    (global.fetch as Mock)
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveSave = resolve;
        })
      )
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveDelete = resolve;
        })
      );
    const user = userEvent.setup();

    render(
      <TribeChannelManagement
        channels={channels}
        tribeSlug="matematica-pro"
      />
    );

    const rondaChannelItem = getChannelItem("Ronda");

    await user.type(
      within(rondaChannelItem).getByRole("textbox", { name: "Nombre" }),
      " general"
    );
    await user.click(
      within(rondaChannelItem).getByRole("button", { name: "Guardar" })
    );
    await user.click(
      within(getChannelItem("Recursos")).getByRole("button", {
        name: "Eliminar",
      })
    );
    await user.click(
      await screen.findByRole("button", { name: "Eliminar canal" })
    );

    expect(screen.getByRole("button", { name: "Eliminar canal" })).toBeDisabled();

    await act(async () => {
      resolveSave(rpcSuccess({
          channel: { ...channels[0], name: "Ronda general" },
          message: "Canal actualizado.", status: "updated",
        }));
    });

    expect(screen.getByRole("button", { name: "Eliminar canal" })).toBeDisabled();
    expect(global.fetch).toHaveBeenCalledTimes(2);

    await act(async () => {
      resolveDelete(rpcSuccess({ message: "Canal eliminado.", status: "deleted" }));
    });

    await waitFor(() => {
      expect(screen.queryByDisplayValue("Recursos")).not.toBeInTheDocument();
    });
  });

  it("titles the delete dialog with the saved name and returns focus to the list after deleting", async () => {
    (global.fetch as Mock).mockResolvedValueOnce(rpcSuccess({ message: "Canal eliminado.", status: "deleted" }));
    const user = userEvent.setup();

    render(
      <TribeChannelManagement
        channels={channels}
        tribeSlug="matematica-pro"
      />
    );

    const recursosChannelItem = getChannelItem("Recursos");

    await user.type(
      within(recursosChannelItem).getByRole("textbox", { name: "Nombre" }),
      " viejos"
    );
    await user.click(
      within(recursosChannelItem).getByRole("button", { name: "Eliminar" })
    );

    expect(
      await screen.findByRole("heading", { name: "¿Eliminar el canal Recursos?" })
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Eliminar canal" }));

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { level: 2, name: "Canales configurados" })
      ).toHaveFocus();
    });
    await waitFor(() => {
      expect(screen.queryByDisplayValue("Recursos viejos")).not.toBeInTheDocument();
    });
  });
});
