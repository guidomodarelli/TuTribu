import { z } from "zod";

import type { TribeIdentityResult } from "./tribe-identity-result";

/** URL schemes allowed for images displayed by the application. */
export const tribeIdentityImageUrlSchema = z.url({ protocol: /^https?$/ });

export const tribeIdentityDtoSchema = z.object({
  coverUrl: tribeIdentityImageUrlSchema.nullable(),
  logoUrl: tribeIdentityImageUrlSchema.nullable(),
}) satisfies z.ZodType<TribeIdentityResult>;

export const tribeIdentityMessageSchema = z.object({ message: z.string().trim().min(1) });

export const tribeIdentitySaveResponseSchema = tribeIdentityMessageSchema.extend({
  identity: tribeIdentityDtoSchema,
});

/** A direct upload reservation uses HTTPS for the upload destination. */
export const tribeImageReservationSchema = z.object({
  deliveryUrl: tribeIdentityImageUrlSchema,
  imageId: z.string().min(1),
  uploadUrl: z.url({ protocol: /^https$/ }),
});
