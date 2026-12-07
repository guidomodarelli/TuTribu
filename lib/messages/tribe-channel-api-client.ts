import type { z } from "zod";

import { channelMessageResponseSchema } from "@/src/modules/messages/application/results/tribe-channel-public-dto-schemas";

const UNCONFIRMED_CHANNEL_CHANGE =
  "No pudimos confirmar el cambio en los canales. Actualizá la pantalla para comprobarlo.";

/** A channel request result whose message is safe to show in the editor. */
export class ChannelRequestError extends Error {
  override name = "ChannelRequestError";
}

/** Reads the mutation DTO before the editor updates its saved snapshot. */
export async function submitChannelRequest<T>(
  url: string,
  method: string,
  schema: z.ZodType<T>,
  body?: Record<string, string | number>
): Promise<T> {
  const response = await fetch(url, {
    body: body ? JSON.stringify(body) : undefined,
    headers: { "Content-Type": "application/json" },
    method,
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const failure = channelMessageResponseSchema.safeParse(payload);
    if (failure.success) throw new ChannelRequestError(failure.data.message);
    throw new ChannelRequestError();
  }
  const result = schema.safeParse(payload);
  if (!result.success) throw new ChannelRequestError(UNCONFIRMED_CHANNEL_CHANGE);

  return result.data;
}
