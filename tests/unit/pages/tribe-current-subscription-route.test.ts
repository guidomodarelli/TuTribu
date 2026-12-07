import { describe, expect, it } from "vitest";

import { DELETE } from "@/app/api/tribes/[slug]/subscriptions/current/route";

describe("current subscription cancellation route", () => {
  it.each(["product=academyy", "product=academy&product=membership"])(
    "rejects an ambiguous cancellation product (%s) before selecting an operation",
    async (query) => {
      const response = await DELETE(
        new Request(`https://tutribu.example.test/api/tribes/matematica-pro/subscriptions/current?${query}`, {
          method: "DELETE",
        }),
        { params: Promise.resolve({ slug: "matematica-pro" }) }
      );

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toEqual({
        message: "Revisá qué suscripción querés cancelar.",
      });
    }
  );
});
