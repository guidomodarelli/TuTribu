import { z } from "zod";

import { tribeIdentityImageUrlSchema } from "@/src/modules/tribes/application/results/tribe-identity-public-dto-schemas";

const identityImageInputSchema = z.string().trim()
  .transform((value) => value || null)
  .pipe(tribeIdentityImageUrlSchema.nullable())
  .nullable();

/** Identity PUT sends both fields. Explicit null or blank text clears an image. */
export const tribeIdentityPutSchema = z.object({
  coverUrl: identityImageInputSchema,
  logoUrl: identityImageInputSchema,
});
