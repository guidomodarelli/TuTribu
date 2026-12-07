import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { TribeCoursesCatalogManagement } from "@/components/courses/tribe-courses-catalog-management";
import type { CourseWithModulesResult } from "@/src/modules/courses/application/results/course-results";

const TRIBE_SLUG = "matematica-pro";

function buildCourse(
  overrides: Partial<CourseWithModulesResult> = {}
): CourseWithModulesResult {
  return {
    accessRequirement: "membership",
    coverImageUrl: null,
    description: null,
    id: "course-1",
    isActive: true,
    lastViewedLessonId: null,
    viewerAccess: { completedLessonCount: 0, status: "available" },
    modules: [],
    sortOrder: 0,
    title: "Inversiones",
    ...overrides,
  };
}

function buildJsonResponse(body: unknown, status = 200): Response {
  return {
    json: async () => body,
    ok: status >= 200 && status < 300,
    status,
  } as Response;
}

describe("TribeCoursesCatalogManagement", () => {
  beforeEach(() => {
    global.fetch = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rejects a blank title with a visible error and focuses the field", async () => {
    const user = userEvent.setup();

    render(
      <TribeCoursesCatalogManagement initialCourses={[]} tribeSlug={TRIBE_SLUG} />
    );

    await user.click(screen.getByRole("button", { name: "Nuevo curso" }));

    const titleInput = await screen.findByRole("textbox", { name: "Título" });

    expect(titleInput).toHaveFocus();

    await user.type(titleInput, "   ");
    await user.click(screen.getByRole("button", { name: "Crear" }));

    expect(screen.getByRole("alert")).toBeVisible();
    expect(titleInput).toHaveAccessibleDescription(/Escribí un título para el curso\./);
    expect(titleInput).toHaveAttribute("aria-invalid", "true");
    expect(titleInput).toHaveFocus();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("creates a course with a trimmed title and returns focus to the new course button", async () => {
    const user = userEvent.setup();
    global.fetch = vi.fn(async () =>
      buildJsonResponse(
        {
          course: {
            coverImageUrl: null,
            description: null,
            id: "course-2",
            isActive: true,
            sortOrder: 0,
            title: "Ahorro",
          },
        },
        201
      )
    );

    render(
      <TribeCoursesCatalogManagement initialCourses={[]} tribeSlug={TRIBE_SLUG} />
    );

    await user.click(screen.getByRole("button", { name: "Nuevo curso" }));
    await user.type(
      await screen.findByRole("textbox", { name: "Título" }),
      "  Ahorro  "
    );
    await user.click(screen.getByRole("button", { name: "Crear" }));

    expect(
      await screen.findByRole("heading", { name: "Ahorro" })
    ).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledWith(
      `/api/tribes/${TRIBE_SLUG}/courses`,
      expect.objectContaining({
        body: expect.stringContaining('"title":"Ahorro"'),
        method: "POST",
      })
    );
    await waitFor(() =>
      expect(screen.queryByRole("textbox", { name: "Título" })).not.toBeInTheDocument()
    );
    expect(screen.getByRole("button", { name: "Nuevo curso" })).toHaveFocus();
  });

  it("focuses the title when editing and returns focus to the edit button on cancel", async () => {
    const user = userEvent.setup();

    render(
      <TribeCoursesCatalogManagement
        initialCourses={[buildCourse()]}
        tribeSlug={TRIBE_SLUG}
      />
    );

    const courseActions = screen.getByRole("group", {
      name: "Acciones del curso Inversiones",
    });
    await user.click(within(courseActions).getByRole("button", { name: "Editar" }));

    const titleInput = await screen.findByRole("textbox", { name: "Título" });

    await waitFor(() => expect(titleInput).toHaveFocus());

    await user.click(screen.getByRole("button", { name: "Cancelar" }));

    const editButton = await screen.findByRole("button", { name: "Editar" });

    await waitFor(() => expect(editButton).toHaveFocus());
  });

  it("keeps the catalog draft open until the server confirms the edit", async () => {
    const user = userEvent.setup();
    global.fetch = vi.fn(async () => buildJsonResponse({ message: "Actualizado." }));

    render(<TribeCoursesCatalogManagement initialCourses={[buildCourse()]} tribeSlug={TRIBE_SLUG} />);

    const actions = screen.getByRole("group", { name: "Acciones del curso Inversiones" });
    await user.click(within(actions).getByRole("button", { name: "Editar" }));
    const title = screen.getByRole("textbox", { name: "Título" });
    await user.clear(title);
    await user.type(title, "Inversiones revisadas");
    await user.click(screen.getByRole("button", { name: "Guardar" }));

    await waitFor(() => expect(screen.getByDisplayValue("Inversiones revisadas")).toBeEnabled());
  });

  it.each([
    { status: 500, message: "No pudimos eliminar el curso." },
    { status: 200, message: "Eliminado." },
  ])("restores a deleted course when the server does not confirm it ($status)", async ({ status, message }) => {
    const user = userEvent.setup();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    global.fetch = vi.fn(async () =>
      buildJsonResponse({ message }, status)
    );

    render(
      <TribeCoursesCatalogManagement
        initialCourses={[buildCourse()]}
        tribeSlug={TRIBE_SLUG}
      />
    );

    await user.click(screen.getByRole("button", { name: "Eliminar" }));

    expect(
      await screen.findByRole("heading", { name: "Inversiones" })
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Eliminar" })).toBeEnabled()
    );
    expect(screen.getByRole("button", { name: "Nuevo curso" })).toHaveFocus();
  });
});
