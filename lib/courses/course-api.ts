import { removedCourseContentResponseSchema } from "@/src/modules/courses/application/results/course-content-mutation-public-dto-schemas";

const HTTP_HEADER_NAME = {
  contentType: "Content-Type",
} as const;

const HTTP_CONTENT_TYPE = {
  applicationJson: "application/json",
} as const;

/** Checks that a successful HTTP response confirms removal of the requested content. */
export async function didConfirmCourseContentRemoval(response: Response, expectedId: string): Promise<boolean> {
  const payload: unknown = await response.json().catch(() => null);
  const confirmation = removedCourseContentResponseSchema.safeParse(payload);
  return confirmation.success && confirmation.data.deletedId === expectedId;
}

/**
 * Sends a JSON request to a course endpoint.
 * @param url - Endpoint.
 * @param method - HTTP method.
 * @param body - JSON body.
 * @returns The response.
 */
export function sendCourseJson(
  url: string,
  method: string,
  body: Record<string, unknown>
): Promise<Response> {
  return fetch(url, {
    body: JSON.stringify(body),
    headers: {
      [HTTP_HEADER_NAME.contentType]: HTTP_CONTENT_TYPE.applicationJson,
    },
    method,
  });
}
