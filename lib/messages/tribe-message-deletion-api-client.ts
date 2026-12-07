import { isTRPCClientError } from "@trpc/client";

import { HTTP_STATUS } from "@/app/api/route-http-status";
import type { AppRouter } from "@/app/api/trpc/router";
import { browserTrpc } from "@/lib/trpc/browser-client";
import { tribeMessageDeletionResponseSchema } from "@/src/modules/messages/application/results/tribe-message-deletion-public-dto-schema";
import { TRIBE_MESSAGE_DELETION_COPY } from "@/src/modules/messages/constants/tribe-message-deletion";

const DELETE_MESSAGE_REQUEST_ERROR_CODE = {
  rejected: "request_rejected",
  invalidConfirmation: "invalid_confirmation",
} as const;

type DeleteMessageRequestErrorCode =
  (typeof DELETE_MESSAGE_REQUEST_ERROR_CODE)[keyof typeof DELETE_MESSAGE_REQUEST_ERROR_CODE];

/** Provides safe feedback for an unconfirmed deletion or a known rejection. */
export class DeleteMessageRequestError extends Error {
  override name = "DeleteMessageRequestError";

  constructor(readonly code: DeleteMessageRequestErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
  }
}

/** Accepts the deletion only if the response identifies the message asked for. */
export async function deleteTribeMessageRequest(
  input: Parameters<typeof browserTrpc.messages.remove.mutate>[0]
) {
  let payload: unknown;
  try {
    payload = await browserTrpc.messages.remove.mutate(input);
  } catch (error) {
    if (isTRPCClientError<AppRouter>(error) && error.data && error.data.httpStatus < HTTP_STATUS.serverError) {
      throw new DeleteMessageRequestError(DELETE_MESSAGE_REQUEST_ERROR_CODE.rejected, error.message, { cause: error });
    }

    throw new DeleteMessageRequestError(
      DELETE_MESSAGE_REQUEST_ERROR_CODE.invalidConfirmation,
      TRIBE_MESSAGE_DELETION_COPY.unconfirmed,
      { cause: error }
    );
  }

  const confirmation = tribeMessageDeletionResponseSchema.refine(
    (value) => value.messageId.toLowerCase() === input.messageId.toLowerCase()
  ).safeParse(payload);
  if (!confirmation.success) {
    throw new DeleteMessageRequestError(
      DELETE_MESSAGE_REQUEST_ERROR_CODE.invalidConfirmation,
      TRIBE_MESSAGE_DELETION_COPY.unconfirmed,
      { cause: confirmation.error }
    );
  }

  return confirmation.data;
}
