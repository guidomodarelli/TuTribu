import { isTRPCClientError } from "@trpc/client";
import type { z } from "zod";

import { HTTP_STATUS } from "@/app/api/route-http-status";
import type { AppRouter } from "@/app/api/trpc/router";
import { browserTrpc } from "@/lib/trpc/browser-client";
import {
  createdLessonCommentResponseSchema,
  lessonCommentsResponseSchema,
  removedLessonCommentResponseSchema,
} from "@/src/modules/courses/application/results/lesson-comment-public-dto-schemas";
import { LESSON_COMMENT_COPY } from "@/src/modules/courses/constants/lesson-comment-copy";

const LESSON_COMMENT_REQUEST_ERROR = { invalidConfirmation: "invalid_confirmation", rejected: "request_rejected" } as const;
type LessonCommentRequestErrorCode =
  (typeof LESSON_COMMENT_REQUEST_ERROR)[keyof typeof LESSON_COMMENT_REQUEST_ERROR];

/** Carries safe feedback after a rejected or unconfirmed change to the discussion. */
export class LessonCommentRequestError extends Error {
  override name = "LessonCommentRequestError";

  constructor(readonly code: LessonCommentRequestErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
  }
}

/** Loads and validates a thread belonging to the selected lesson. */
export async function listLessonCommentsRequest(
  input: Parameters<typeof browserTrpc.courses.comments.list.query>[0],
  signal: AbortSignal
) {
  const response = await browserTrpc.courses.comments.list.query(input, { signal });
  return lessonCommentsResponseSchema.refine(
    ({ comments }) => comments.every((comment) => comment.lessonId.toLowerCase() === input.lessonId.toLowerCase())
  ).parse(response);
}

async function readLessonCommentMutation<Confirmation>(
  request: () => Promise<unknown>,
  schema: z.ZodType<Confirmation>,
  unconfirmedMessage: string
): Promise<Confirmation> {
  let payload: unknown;
  try {
    payload = await request();
  } catch (error) {
    if (isTRPCClientError<AppRouter>(error) && error.data && error.data.httpStatus < HTTP_STATUS.serverError) {
      throw new LessonCommentRequestError(LESSON_COMMENT_REQUEST_ERROR.rejected, error.message, { cause: error });
    }
    throw new LessonCommentRequestError(
      LESSON_COMMENT_REQUEST_ERROR.invalidConfirmation,
      unconfirmedMessage,
      { cause: error }
    );
  }
  const confirmation = schema.safeParse(payload);
  if (!confirmation.success) {
    throw new LessonCommentRequestError(
      LESSON_COMMENT_REQUEST_ERROR.invalidConfirmation,
      unconfirmedMessage,
      { cause: confirmation.error }
    );
  }
  return confirmation.data;
}

/** Confirms the comment in the intended lesson before replacing the draft. */
export function createLessonCommentRequest(
  input: Parameters<typeof browserTrpc.courses.comments.create.mutate>[0]
) {
  return readLessonCommentMutation(
    () => browserTrpc.courses.comments.create.mutate(input),
    createdLessonCommentResponseSchema.refine(
      ({ comment }) => comment.lessonId.toLowerCase() === input.lessonId.toLowerCase()
    ),
    LESSON_COMMENT_COPY.publishUnconfirmed
  );
}

/** Confirms which comment the server removed. */
export function removeLessonCommentRequest(
  input: Parameters<typeof browserTrpc.courses.comments.remove.mutate>[0]
) {
  return readLessonCommentMutation(
    () => browserTrpc.courses.comments.remove.mutate(input),
    removedLessonCommentResponseSchema.refine(
      ({ commentId }) => commentId.toLowerCase() === input.commentId.toLowerCase()
    ),
    LESSON_COMMENT_COPY.removalUnconfirmed
  );
}
