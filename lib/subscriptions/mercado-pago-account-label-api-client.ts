import { isTRPCClientError } from "@trpc/client";

import { HTTP_STATUS } from "@/app/api/route-http-status";
import type { AppRouter } from "@/app/api/trpc/router";
import { browserTrpc } from "@/lib/trpc/browser-client";
import { mercadoPagoAccountLabelResponseSchema } from "@/src/modules/subscriptions/application/results/mercado-pago-account-label-public-dto-schemas";
import { MERCADO_PAGO_ACCOUNT_LABEL_COPY } from "@/src/modules/subscriptions/constants/mercado-pago-account-label";

const ACCOUNT_LABEL_REQUEST_ERROR = {
  invalidConfirmation: "invalid_confirmation",
  rejected: "request_rejected",
} as const;

type AccountLabelRequestErrorCode =
  (typeof ACCOUNT_LABEL_REQUEST_ERROR)[keyof typeof ACCOUNT_LABEL_REQUEST_ERROR];

/** Contains feedback that is safe to show in the alias editor. */
export class AccountLabelRequestError extends Error {
  override name = "AccountLabelRequestError";

  constructor(readonly code: AccountLabelRequestErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
  }
}

/** Confirms the alias of the same account before the editor commits a response. */
export async function updateMercadoPagoAccountLabelRequest(
  input: Parameters<typeof browserTrpc.subscriptions.updateAccountLabel.mutate>[0]
) {
  let payload: unknown;
  try {
    payload = await browserTrpc.subscriptions.updateAccountLabel.mutate(input);
  } catch (error) {
    if (isTRPCClientError<AppRouter>(error) && error.data && error.data.httpStatus < HTTP_STATUS.serverError) {
      throw new AccountLabelRequestError(ACCOUNT_LABEL_REQUEST_ERROR.rejected, error.message, { cause: error });
    }
    throw new AccountLabelRequestError(
      ACCOUNT_LABEL_REQUEST_ERROR.invalidConfirmation,
      MERCADO_PAGO_ACCOUNT_LABEL_COPY.unconfirmed,
      { cause: error }
    );
  }

  const confirmation = mercadoPagoAccountLabelResponseSchema.safeParse(payload);
  if (!confirmation.success) {
    throw new AccountLabelRequestError(
      ACCOUNT_LABEL_REQUEST_ERROR.invalidConfirmation,
      MERCADO_PAGO_ACCOUNT_LABEL_COPY.unconfirmed,
      { cause: confirmation.error }
    );
  }
  if (confirmation.data.account.id.toLowerCase() !== input.paymentIntegrationId.toLowerCase()) {
    throw new AccountLabelRequestError(
      ACCOUNT_LABEL_REQUEST_ERROR.invalidConfirmation,
      MERCADO_PAGO_ACCOUNT_LABEL_COPY.unconfirmed
    );
  }
  return confirmation.data;
}
