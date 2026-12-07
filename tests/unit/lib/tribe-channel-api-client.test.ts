import { afterEach, describe, expect, it, vi } from "vitest";

import { createTribeChannelRequest } from "@/lib/messages/tribe-channel-api-client";

describe("createTribeChannelRequest", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    [{ error: { code: -32003, message: "No tenés permiso.", data: { code: "FORBIDDEN", httpStatus: 403 } } }, 403, "request_rejected"],
    [{ result: { data: { status: "created", message: "Canal creado." } } }, 200, "invalid_confirmation"],
    [{ result: { data: { status: "duplicate_slug", message: "Ya existe el canal." } } }, 200, "request_rejected"],
  ])("distinguishes a request rejection from an invalid confirmation", async (body, status, code) => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(body, { status })));

    await expect(createTribeChannelRequest({ tribeSlug: "test", name: "Novedades", emoji: "⭐" }))
      .rejects.toMatchObject({ name: "ChannelRequestError", code });
  });
});
