import { isTRPCClientError } from "@trpc/client";
import type { z } from "zod";

import { HTTP_STATUS } from "@/app/api/route-http-status";
import type { AppRouter } from "@/app/api/trpc/router";

const SUBSCRIPTION_REQUEST_ERROR = {
  invalidConfirmation: "invalid_confirmation",
  rejected: "request_rejected",
} as const;

type SubscriptionRequestErrorCode =
  (typeof SUBSCRIPTION_REQUEST_ERROR)[keyof typeof SUBSCRIPTION_REQUEST_ERROR];

/** Carries feedback that subscription editors can show to users. */
export class SubscriptionMutationRequestError extends Error {
  override name = "SubscriptionMutationRequestError";

  constructor(readonly code: SubscriptionRequestErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
  }
}

/** Distinguishes a definite rejection from a response that cannot confirm a change. */
export async function readConfirmedSubscriptionMutation<Confirmation>(
  request: () => Promise<unknown>,
  schema: z.ZodType<Confirmation>,
  unconfirmedMessage: string
): Promise<Confirmation> {
  let payload: unknown;
  try {
    payload = await request();
  } catch (error) {
    if (isTRPCClientError<AppRouter>(error) && error.data && error.data.httpStatus < HTTP_STATUS.serverError) {
      throw new SubscriptionMutationRequestError(SUBSCRIPTION_REQUEST_ERROR.rejected, error.message, { cause: error });
    }
    throw new SubscriptionMutationRequestError(
      SUBSCRIPTION_REQUEST_ERROR.invalidConfirmation,
      unconfirmedMessage,
      { cause: error }
    );
  }

  const confirmation = schema.safeParse(payload);
  if (!confirmation.success) {
    throw new SubscriptionMutationRequestError(
      SUBSCRIPTION_REQUEST_ERROR.invalidConfirmation,
      unconfirmedMessage,
      { cause: confirmation.error }
    );
  }

  return confirmation.data;
}
