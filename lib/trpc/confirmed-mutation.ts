import { isTRPCClientError } from "@trpc/client";
import type { z } from "zod";

import { HTTP_STATUS } from "@/app/api/route-http-status";
import type { AppRouter } from "@/app/api/trpc/router";

const MUTATION_CONFIRMATION_ERROR_CODE = {
  invalidConfirmation: "invalid_confirmation",
  rejected: "request_rejected",
} as const;

type MutationConfirmationErrorCode =
  (typeof MUTATION_CONFIRMATION_ERROR_CODE)[keyof typeof MUTATION_CONFIRMATION_ERROR_CODE];

/** Carries feedback that the interface can show to users. */
export class MutationConfirmationError extends Error {
  override name = "MutationConfirmationError";

  constructor(readonly code: MutationConfirmationErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
  }
}

/** Distinguishes a definite rejection from a response that cannot confirm a change. */
export async function readConfirmedMutation<Confirmation>(
  request: () => Promise<unknown>,
  schema: z.ZodType<Confirmation>,
  unconfirmedMessage: string
): Promise<Confirmation> {
  let payload: unknown;
  try {
    payload = await request();
  } catch (error) {
    if (isTRPCClientError<AppRouter>(error) && error.data && error.data.httpStatus < HTTP_STATUS.serverError) {
      throw new MutationConfirmationError(MUTATION_CONFIRMATION_ERROR_CODE.rejected, error.message, { cause: error });
    }
    throw new MutationConfirmationError(
      MUTATION_CONFIRMATION_ERROR_CODE.invalidConfirmation,
      unconfirmedMessage,
      { cause: error }
    );
  }

  const confirmation = schema.safeParse(payload);
  if (!confirmation.success) {
    throw new MutationConfirmationError(
      MUTATION_CONFIRMATION_ERROR_CODE.invalidConfirmation,
      unconfirmedMessage,
      { cause: confirmation.error }
    );
  }

  return confirmation.data;
}
