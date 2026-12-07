import { afterEach, describe, expect, it, vi } from "vitest";

import { submitChannelRequest } from "@/lib/messages/tribe-channel-api-client";
import { channelSaveResponseSchema } from "@/src/modules/messages/application/results/tribe-channel-public-dto-schemas";

describe("submitChannelRequest", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    [{ message: "No tenés permiso." }, 403, "request_rejected"],
    [{ message: "Canal actualizado." }, 200, "invalid_confirmation"],
  ])("distinguishes a request rejection from an invalid confirmation", async (body, status, code) => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(body, { status })));

    await expect(submitChannelRequest("/api/tribes/test/channels", "POST", channelSaveResponseSchema))
      .rejects.toMatchObject({ name: "ChannelRequestError", code });
  });
});
