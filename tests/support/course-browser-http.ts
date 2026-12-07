import { ROUTES } from "@/src/constants/routes";

/** Supplies the empty lesson discussion alongside the other course endpoints exercised by a test. */
export function courseBrowserResponse(request: RequestInfo | URL, body: unknown = {}): Response {
  if (String(request).startsWith(`${ROUTES.api.trpc}/courses.comments.list?`)) {
    return Response.json({ result: { data: { comments: [] } } });
  }

  return Response.json(body);
}
