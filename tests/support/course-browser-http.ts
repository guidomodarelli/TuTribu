import { ROUTES } from "@/src/constants/routes";

/** Supplies the empty lesson discussion alongside the other course endpoints exercised by a test. */
export function courseBrowserResponse(request: RequestInfo | URL, init?: RequestInit): Response {
  if (String(request).startsWith(`${ROUTES.api.trpc}/courses.comments.list?`)) {
    return Response.json({ result: { data: { comments: [] } } });
  }

  if (String(request) === `${ROUTES.api.trpc}/courses.setLessonCompletion`) {
    const { lessonId, completed } = JSON.parse(String(init?.body)) as { lessonId: string; completed: boolean };
    return Response.json({ result: { data: { lessonId, completed, message: "Progreso guardado." } } });
  }

  return Response.json({});
}
