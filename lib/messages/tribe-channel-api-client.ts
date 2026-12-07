import { isTRPCClientError } from "@trpc/client";
import type { z } from "zod";

import type { AppRouter } from "@/app/api/trpc/router";
import { browserTrpc } from "@/lib/trpc/browser-client";
import {
  channelRpcDeleteResponseSchema,
  channelRpcCreateResponseSchema,
  channelRpcUpdateResponseSchema,
} from "@/src/modules/messages/application/results/tribe-channel-public-dto-schemas";
import { TRIBE_CHANNEL_MUTATION_STATUS } from "@/src/modules/messages/constants/message-round";

const UNCONFIRMED_CHANNEL_CHANGE =
  "No pudimos confirmar el cambio en los canales. Actualizá la pantalla para comprobarlo.";

const CHANNEL_REQUEST_ERROR_CODE = {
  invalidConfirmation: "invalid_confirmation",
  requestRejected: "request_rejected",
} as const;

type ChannelRequestErrorCode =
  (typeof CHANNEL_REQUEST_ERROR_CODE)[keyof typeof CHANNEL_REQUEST_ERROR_CODE];

/** A channel request result whose message is safe to show in the editor. */
export class ChannelRequestError extends Error {
  override name = "ChannelRequestError";

  constructor(readonly code: ChannelRequestErrorCode, message?: string, options?: ErrorOptions) {
    super(message, options);
  }
}

/** Checks the typed mutation response before the editor applies it. */
async function readChannelMutation<T>(request: () => Promise<T>, schema: z.ZodType<T>): Promise<T> {
  let payload: T;
  try {
    payload = await request();
  } catch (error) {
    throw new ChannelRequestError(
      CHANNEL_REQUEST_ERROR_CODE.requestRejected,
      isTRPCClientError<AppRouter>(error) && error.data ? error.message : undefined,
      { cause: error }
    );
  }

  const result = schema.safeParse(payload);
  if (!result.success) {
    throw new ChannelRequestError(
      CHANNEL_REQUEST_ERROR_CODE.invalidConfirmation,
      UNCONFIRMED_CHANNEL_CHANGE,
      { cause: result.error }
    );
  }

  return result.data;
}

function readSavedChannel(response: z.infer<typeof channelRpcCreateResponseSchema> | z.infer<typeof channelRpcUpdateResponseSchema>) {
  if ("channel" in response) return response;
  throw new ChannelRequestError(CHANNEL_REQUEST_ERROR_CODE.requestRejected, response.message);
}

/** Creates a channel and returns the saved row. */
export async function createTribeChannelRequest(
  input: Parameters<typeof browserTrpc.channels.create.mutate>[0]
) {
  return readSavedChannel(await readChannelMutation(
    () => browserTrpc.channels.create.mutate(input),
    channelRpcCreateResponseSchema
  ));
}

/** Saves the editable channel fields and returns the saved row. */
export async function updateTribeChannelRequest(
  input: Parameters<typeof browserTrpc.channels.update.mutate>[0]
) {
  return readSavedChannel(await readChannelMutation(
    () => browserTrpc.channels.update.mutate(input),
    channelRpcUpdateResponseSchema
  ));
}

/** Removes a channel only after the server confirms deletion. */
export async function deleteTribeChannelRequest(
  input: Parameters<typeof browserTrpc.channels.remove.mutate>[0]
) {
  const response = await readChannelMutation(
    () => browserTrpc.channels.remove.mutate(input),
    channelRpcDeleteResponseSchema
  );
  if (response.status === TRIBE_CHANNEL_MUTATION_STATUS.deleted ||
    response.status === TRIBE_CHANNEL_MUTATION_STATUS.movedAndDeleted) return response;

  throw new ChannelRequestError(CHANNEL_REQUEST_ERROR_CODE.requestRejected, response.message);
}
