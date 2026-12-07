import type { z } from "zod";

import {
  tribeMessageLikersResponseSchema,
  tribeMessageRepliesResponseSchema,
  tribeRoundMessageResponseSchema,
} from "@/src/modules/messages/application/results/tribe-round-public-dto-schemas";

const DISCUSSION_READ_ERROR = { invalidResponse: "invalid_response", rejected: "request_rejected" } as const;
type DiscussionReadErrorCode = (typeof DISCUSSION_READ_ERROR)[keyof typeof DISCUSSION_READ_ERROR];

/** Represents an unusable discussion result with safe copy for the browser. */
class DiscussionReadError extends Error {
  override name = "DiscussionReadError";

  constructor(readonly code: DiscussionReadErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
  }
}

async function readDiscussion<Reply>(
  url: string,
  schema: z.ZodType<Reply>,
  fallbackMessage: string,
  signal: AbortSignal
): Promise<Reply> {
  let response: Response;
  try {
    response = await fetch(url, { signal });
  } catch (error) {
    throw new DiscussionReadError(DISCUSSION_READ_ERROR.rejected, fallbackMessage, { cause: error });
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const failure = tribeRoundMessageResponseSchema.safeParse(body);
    throw new DiscussionReadError(
      DISCUSSION_READ_ERROR.rejected,
      failure.success ? failure.data.message : fallbackMessage
    );
  }

  const result = schema.safeParse(body);
  if (!result.success) {
    throw new DiscussionReadError(DISCUSSION_READ_ERROR.invalidResponse, fallbackMessage, { cause: result.error });
  }
  return result.data;
}

/** Reads the thread without turning an invalid answer into an empty list. */
export function readMessageRepliesRequest(url: string, fallbackMessage: string, signal: AbortSignal) {
  return readDiscussion(url, tribeMessageRepliesResponseSchema, fallbackMessage, signal);
}

/** Reads the names and total count projected by the server. */
export function readMessageLikersRequest(url: string, fallbackMessage: string, signal: AbortSignal) {
  return readDiscussion(url, tribeMessageLikersResponseSchema, fallbackMessage, signal);
}
