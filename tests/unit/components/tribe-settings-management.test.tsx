import { vi, describe, it, expect, beforeEach, type Mock } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "@golfo/ui";

import { TribeSettingsManagement } from "@/components/tribes/tribe-settings-management";
import type * as GolfoUiModule from "@golfo/ui";

// Preserve the existing Sonner double to isolate its timers and global notification store.
vi.mock("@golfo/ui", async () => ({
  ...await vi.importActual<typeof GolfoUiModule>("@golfo/ui"),
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

const identity = {
  coverUrl: "https://images.example.com/cover.jpg",
  logoUrl: "https://images.example.com/logo.png",
};

describe("TribeSettingsManagement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    global.fetch = vi.fn();
  });

  it("renders the current identity with logo and cover previews", () => {
    render(<TribeSettingsManagement identity={identity} tribeSlug="test" />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Ajustes" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Identidad" })
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Logo")).toHaveValue(identity.logoUrl);
    expect(screen.getByLabelText("Portada")).toHaveValue(identity.coverUrl);
    expect(
      screen.getByRole("img", { name: "Vista previa del logo" })
    ).toHaveAttribute("src", identity.logoUrl);
    expect(
      screen.getByRole("img", { name: "Vista previa de la portada" })
    ).toHaveAttribute("src", identity.coverUrl);
  });

  it("renders empty placeholders instead of previews when there is no identity yet", () => {
    render(<TribeSettingsManagement identity={null} tribeSlug="test" />);

    expect(screen.getByLabelText("Logo")).toHaveValue("");
    expect(screen.getByLabelText("Portada")).toHaveValue("");
    expect(
      screen.queryByRole("img", { name: "Vista previa del logo" })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("img", { name: "Vista previa de la portada" })
    ).not.toBeInTheDocument();
    expect(screen.getByText("Sin logo")).toBeInTheDocument();
    expect(screen.getByText("Sin portada")).toBeInTheDocument();
  });

  it("shows a validation error next to the field and does not submit an invalid URL", async () => {
    const user = userEvent.setup();

    render(<TribeSettingsManagement identity={null} tribeSlug="test" />);

    await user.type(screen.getByLabelText("Logo"), "not-a-url");
    await user.click(screen.getByRole("button", { name: "Guardar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Ingresá una URL válida que empiece con http:// o https://"
    );
    expect(screen.getByLabelText("Logo")).toHaveAttribute(
      "aria-invalid",
      "true"
    );
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("saves the trimmed identity and clears removed images", async () => {
    const user = userEvent.setup();

    (global.fetch as Mock).mockResolvedValueOnce({
      json: async () => ({ message: "Ajustes actualizados.", identity: { coverUrl: null, logoUrl: "https://images.example.com/new-logo.png" } }),
      ok: true,
    });

    render(<TribeSettingsManagement identity={identity} tribeSlug="test" />);

    await user.clear(screen.getByLabelText("Portada"));
    await user.clear(screen.getByLabelText("Logo"));
    await user.type(
      screen.getByLabelText("Logo"),
      "  https://images.example.com/new-logo.png  "
    );
    await user.click(screen.getByRole("button", { name: "Guardar" }));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "/api/tribes/test/settings",
        expect.objectContaining({
          body: JSON.stringify({
            coverUrl: null,
            logoUrl: "https://images.example.com/new-logo.png",
          }),
          method: "PUT",
        })
      );
    });
    expect(toast.success).toHaveBeenCalledWith("Ajustes actualizados.");
  });

  it("keeps the draft when the response does not confirm which images were saved", async () => {
    const user = userEvent.setup();
    (global.fetch as Mock).mockResolvedValueOnce(Response.json({ message: "Ajustes actualizados." }));

    render(<TribeSettingsManagement identity={identity} tribeSlug="test" />);
    const logo = screen.getByLabelText("Logo");
    await user.clear(logo);
    await user.type(logo, "https://images.example.com/draft.png");
    await user.click(screen.getByRole("button", { name: "Guardar" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(
      "No pudimos confirmar que se hayan guardado los ajustes. Actualizá la pantalla para comprobarlo."
    ));
    expect(logo).toHaveValue("https://images.example.com/draft.png");
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("uploads a logo file and fills the URL with its delivery link", async () => {
    const user = userEvent.setup();

    (global.fetch as Mock)
      .mockResolvedValueOnce({
        json: async () => ({
          deliveryUrl: "https://images.example.com/uploaded-logo.png",
          imageId: "image-1",
          uploadUrl: "https://upload.example.com/image-1",
        }),
        ok: true,
      })
      .mockResolvedValueOnce({ json: async () => ({}), ok: true });

    render(<TribeSettingsManagement identity={null} tribeSlug="test" />);

    const [logoUploadInput] = screen.getAllByLabelText("Subir imagen");
    const logoFile = new File(["logo"], "logo.png", { type: "image/png" });

    await user.upload(logoUploadInput, logoFile);

    await waitFor(() => {
      expect(screen.getByLabelText("Logo")).toHaveValue(
        "https://images.example.com/uploaded-logo.png"
      );
    });
    expect(global.fetch).toHaveBeenNthCalledWith(
      1,
      "/api/tribes/test/images",
      expect.objectContaining({ method: "POST" })
    );
    expect(
      await screen.findByRole("img", { name: "Vista previa del logo" })
    ).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith(
      "Imagen subida. Guardá los cambios para aplicarla."
    );
  });

  it("rejects files that are not images without uploading them", async () => {
    const user = userEvent.setup({ applyAccept: false });

    render(<TribeSettingsManagement identity={null} tribeSlug="test" />);

    const [logoUploadInput] = screen.getAllByLabelText("Subir imagen");
    const textFile = new File(["hello"], "notes.txt", { type: "text/plain" });

    await user.upload(logoUploadInput, textFile);

    expect(toast.error).toHaveBeenCalledWith(
      "Elegí un archivo de imagen (JPG, PNG, GIF o WebP)."
    );
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("shows the save fallback instead of the raw browser message when the network fails", async () => {
    const user = userEvent.setup();

    (global.fetch as Mock).mockRejectedValueOnce(new TypeError("Failed to fetch"));

    render(<TribeSettingsManagement identity={identity} tribeSlug="test" />);

    await user.click(screen.getByRole("button", { name: "Guardar" }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("No pudimos guardar los ajustes.");
    });
    expect(toast.error).not.toHaveBeenCalledWith("Failed to fetch");
    expect(screen.getByRole("button", { name: "Guardar" })).toBeEnabled();
  });

  it("replaces a preview that fails to load with a visible notice until the URL changes", async () => {
    const user = userEvent.setup();

    render(<TribeSettingsManagement identity={identity} tribeSlug="test" />);

    fireEvent.error(screen.getByRole("img", { name: "Vista previa del logo" }));

    expect(await screen.findByText("No pudimos cargar el logo")).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.queryByRole("img", { name: "Vista previa del logo" })
      ).not.toBeInTheDocument();
    });

    await user.type(screen.getByLabelText("Logo"), "?v=2");

    expect(
      await screen.findByRole("img", { name: "Vista previa del logo" })
    ).toHaveAttribute("src", identity.logoUrl + "?v=2");
  });

  it("locks the URL input while its image is uploading", async () => {
    const user = userEvent.setup();

    (global.fetch as Mock).mockImplementationOnce(() => new Promise(() => {}));

    render(<TribeSettingsManagement identity={null} tribeSlug="test" />);

    const [logoUploadInput] = screen.getAllByLabelText("Subir imagen");

    await user.upload(
      logoUploadInput,
      new File(["logo"], "logo.png", { type: "image/png" })
    );

    expect(screen.getByLabelText("Logo")).toBeDisabled();
    expect(screen.getByLabelText("Portada")).toBeEnabled();
    expect(screen.getByText("Subiendo...")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Guardar" })).toBeDisabled();
  });
});
