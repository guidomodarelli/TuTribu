import { describe, expect, it } from "vitest";

import { readTribeSaveResponseMessage } from "@/lib/tribes/tribe-save-response";

const copy = { fallbackSaveError: "No pudimos guardar los cambios." };

describe("readTribeSaveResponseMessage", () => {
  it("preserves a valid confirmation from the route", async () => {
    await expect(readTribeSaveResponseMessage(
      Response.json({ message: "Historia actualizada." }), copy
    )).resolves.toBe("Historia actualizada.");
  });

  it.each([{}, null, { message: 42 }])("rejects a success without a valid confirmation", async (body) => {
    await expect(readTribeSaveResponseMessage(Response.json(body), copy))
      .rejects.toThrow("No pudimos confirmar que se hayan guardado los cambios.");
  });

  it("shows safe fallback copy when a failing route has no usable JSON", async () => {
    await expect(readTribeSaveResponseMessage(new Response(null, { status: 502 }), copy))
      .rejects.toThrow(copy.fallbackSaveError);
  });
});
