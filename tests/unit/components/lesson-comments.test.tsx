import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { LessonComments } from "@/components/courses/lesson-comments";
import type { LessonCommentResult } from "@/src/modules/courses/application/results/course-results";

const TRIBE_SLUG = "matematica-pro";
const LESSON_ID = "3e5d4b7a-2d12-49b3-9d7e-8f14ca97108a";
const COMMENT_ID = "fbc7c9a3-d267-4b67-8db6-7f5251dd78d2";

const existingComment: LessonCommentResult = {
  authorId: "u1",
  authorImageUrl: null,
  authorName: "Guido",
  canDelete: true,
  content: "Muy buena lección",
  createdAt: "2026-07-12T10:00:00Z",
  id: COMMENT_ID,
  lessonId: LESSON_ID,
};

function buildJsonResponse(body: unknown, status = 200): Response {
  return Response.json(status === 500 ? body : { result: { data: body } }, { status });
}

describe("LessonComments", () => {
  beforeEach(() => {
    global.fetch = vi.fn(async () =>
      buildJsonResponse({ comments: [existingComment] })
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("loads and renders the lesson comment thread", async () => {
    render(<LessonComments lessonId={LESSON_ID} tribeSlug={TRIBE_SLUG} />);

    expect(await screen.findByText("Muy buena lección")).toBeInTheDocument();
    expect(screen.getByText("Guido")).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringMatching(/^\/api\/trpc\/courses\.comments\.list\?input=/),
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
  });

  it("shows the empty state when the lesson has no comments", async () => {
    global.fetch = vi.fn(async () =>
      buildJsonResponse({ comments: [] })
    );

    render(<LessonComments lessonId={LESSON_ID} tribeSlug={TRIBE_SLUG} />);

    expect(
      await screen.findByText(/Todavía no hay comentarios/)
    ).toBeInTheDocument();
  });

  it("publishes a comment and appends the server response to the thread", async () => {
    const createdComment: LessonCommentResult = {
      ...existingComment,
      content: "Nueva consulta",
      id: "2cf7b08c-d3be-432b-a7d7-4bc3cccb4324",
    };
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST") {
        return buildJsonResponse({ comment: createdComment, message: "Comentario publicado." }, 201);
      }
      return buildJsonResponse({ comments: [existingComment] });
    });
    const user = userEvent.setup();

    render(<LessonComments lessonId={LESSON_ID} tribeSlug={TRIBE_SLUG} />);
    await screen.findByText("Muy buena lección");

    await user.type(
      screen.getByPlaceholderText("Escribí un comentario"),
      "Nueva consulta"
    );
    await user.click(screen.getByRole("button", { name: "Comentar" }));

    expect(await screen.findByText("Nueva consulta")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Escribí un comentario")).toHaveValue("");
  });

  it("removes a comment after a confirmed deletion", async () => {
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST") {
        return buildJsonResponse({ commentId: COMMENT_ID, message: "Comentario eliminado." });
      }
      return buildJsonResponse({ comments: [existingComment] });
    });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const user = userEvent.setup();

    render(<LessonComments lessonId={LESSON_ID} tribeSlug={TRIBE_SLUG} />);
    await screen.findByText("Muy buena lección");

    await user.click(
      screen.getByRole("button", { name: "Eliminar comentario" })
    );

    await waitFor(() => {
      expect(screen.queryByText("Muy buena lección")).not.toBeInTheDocument();
    });
    expect(global.fetch).toHaveBeenCalledWith(
      "/api/trpc/courses.comments.remove",
      expect.objectContaining({
        body: JSON.stringify({ commentId: COMMENT_ID, tribeSlug: TRIBE_SLUG }),
        method: "POST",
      })
    );
  });

  it("shows a load error when the server does not send a valid thread", async () => {
    global.fetch = vi.fn(async () => buildJsonResponse({}));

    render(<LessonComments lessonId={LESSON_ID} tribeSlug={TRIBE_SLUG} />);

    expect(await screen.findByRole("alert")).toHaveTextContent("No pudimos cargar los comentarios.");
    expect(screen.queryByText(/Todavía no hay comentarios/)).not.toBeInTheDocument();
  });

  it("keeps the draft when the server does not confirm the new comment", async () => {
    global.fetch = vi.fn(async (_input, init) => init?.method === "POST"
      ? buildJsonResponse({ message: "Publicado." }, 201)
      : buildJsonResponse({ comments: [existingComment] }));
    const user = userEvent.setup();
    render(<LessonComments lessonId={LESSON_ID} tribeSlug={TRIBE_SLUG} />);
    await screen.findByText("Muy buena lección");

    const draft = screen.getByRole("textbox", { name: "Escribí un comentario" });
    await user.type(draft, "Consulta pendiente");
    await user.click(screen.getByRole("button", { name: "Comentar" }));

    await waitFor(() => expect(screen.getByRole("button", { name: "Comentar" })).toBeEnabled());
    expect(draft).toHaveValue("Consulta pendiente");
  });

  it("does not hide a comment before receiving a deletion confirmation", async () => {
    global.fetch = vi.fn(async (_input, init) => init?.method === "POST"
      ? buildJsonResponse({})
      : buildJsonResponse({ comments: [existingComment] }));
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const user = userEvent.setup();

    render(<LessonComments lessonId={LESSON_ID} tribeSlug={TRIBE_SLUG} />);
    await screen.findByText("Muy buena lección");
    await user.click(screen.getByRole("button", { name: "Eliminar comentario" }));

    await waitFor(() => expect(screen.getByRole("button", { name: "Eliminar comentario" })).toBeEnabled());
    expect(screen.getByText("Muy buena lección")).toBeInTheDocument();
  });

  it("announces the loading state until the thread arrives", async () => {
    render(<LessonComments lessonId={LESSON_ID} tribeSlug={TRIBE_SLUG} />);

    expect(screen.getByRole("status")).toHaveTextContent("Cargando comentarios…");
    expect(await screen.findByText("Muy buena lección")).toBeInTheDocument();
    expect(screen.queryByText("Cargando comentarios…")).not.toBeInTheDocument();
  });

  it("labels the comment box for assistive technology", async () => {
    render(<LessonComments lessonId={LESSON_ID} tribeSlug={TRIBE_SLUG} />);
    await screen.findByText("Muy buena lección");

    expect(
      screen.getByRole("textbox", { name: "Escribí un comentario" })
    ).toBeInTheDocument();
  });

  it("publishes with Ctrl+Enter and ignores repeated submits while the request is in flight", async () => {
    let resolveCreate: (response: Response) => void = () => undefined;
    const createdComment: LessonCommentResult = {
      ...existingComment,
      content: "Atajo de teclado",
      id: "e20066a5-e6ce-4df7-84b1-b22c6f6e11e3",
    };
    global.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST") {
        return new Promise<Response>((resolve) => {
          resolveCreate = resolve;
        });
      }
      return Promise.resolve(buildJsonResponse({ comments: [existingComment] }));
    });
    const user = userEvent.setup();

    render(<LessonComments lessonId={LESSON_ID} tribeSlug={TRIBE_SLUG} />);
    await screen.findByText("Muy buena lección");

    const commentBox = screen.getByRole("textbox", {
      name: "Escribí un comentario",
    });
    await user.type(commentBox, "Atajo de teclado");
    await user.keyboard("{Control>}{Enter}{/Control}");
    await user.keyboard("{Control>}{Enter}{/Control}");

    expect(
      screen.getByRole("button", { name: "Publicando…" })
    ).toBeDisabled();

    resolveCreate(buildJsonResponse({ comment: createdComment, message: "Comentario publicado." }, 201));

    expect(await screen.findByText("Atajo de teclado")).toBeInTheDocument();
    const postCalls = vi
      .mocked(global.fetch)
      .mock.calls.filter(([, init]) => init?.method === "POST");
    expect(postCalls).toHaveLength(1);
  });

  it("keeps focus inside the thread after deleting a comment", async () => {
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST") {
        return buildJsonResponse({ commentId: COMMENT_ID, message: "Comentario eliminado." });
      }
      return buildJsonResponse({ comments: [existingComment] });
    });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const user = userEvent.setup();

    render(<LessonComments lessonId={LESSON_ID} tribeSlug={TRIBE_SLUG} />);
    await screen.findByText("Muy buena lección");

    await user.click(
      screen.getByRole("button", { name: "Eliminar comentario" })
    );

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Comentarios" })).toHaveFocus()
    );
  });

  it("retries loading the thread after a failure", async () => {
    let requestCount = 0;
    global.fetch = vi.fn(async () => {
      requestCount += 1;
      return requestCount === 1
        ? buildJsonResponse({ message: "boom" }, 500)
        : buildJsonResponse({ comments: [existingComment] });
    });
    const user = userEvent.setup();

    render(<LessonComments lessonId={LESSON_ID} tribeSlug={TRIBE_SLUG} />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No pudimos cargar los comentarios."
    );

    await user.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByText("Muy buena lección")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows a load error state when the thread request fails", async () => {
    global.fetch = vi.fn(async () =>
      buildJsonResponse({ message: "boom" }, 500)
    );

    render(<LessonComments lessonId={LESSON_ID} tribeSlug={TRIBE_SLUG} />);

    expect(
      await screen.findByText("No pudimos cargar los comentarios.")
    ).toBeInTheDocument();
  });
});
