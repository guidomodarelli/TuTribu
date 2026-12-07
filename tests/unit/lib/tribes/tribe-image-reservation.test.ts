import { describe, expect, it } from "vitest";

import { readTribeImageReservation } from "@/lib/tribes/tribe-image-reservation";

const reservation = {
  deliveryUrl: "https://images.example.test/sample.png",
  imageId: "example-image",
  uploadUrl: "https://upload.example.test/one-time",
};

describe("readTribeImageReservation", () => {
  it("passes a complete HTTPS reservation to the uploader", async () => {
    await expect(readTribeImageReservation(Response.json(reservation))).resolves.toEqual({ reservation });
  });

  it.each([null, {}, { ...reservation, uploadUrl: 12 }, {
    ...reservation,
    uploadUrl: "http://upload.example.test/one-time",
  }])("does not attempt an upload with an unusable reservation", async (body) => {
    await expect(readTribeImageReservation(Response.json(body))).resolves.toEqual({ reservation: null });
  });
});
