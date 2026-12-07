/** Defines own checkout input and public HTTP DTOs, never provider-response schemas. @module subscription-start-route-schemas */
import { z } from "zod";
import { TRIBE_SLUG_PATTERN } from "@/src/modules/tribes/domain/value-objects/tribe-slug";

/** Rejects malformed tenant identities before resolving request dependencies. */
export const subscriptionStartParamsSchema = z.object({
  slug: z.string().trim().toLowerCase().regex(TRIBE_SLUG_PATTERN),
});
/** Keeps omission distinct from unusable tokens; an omitted or empty token means payment retry. */
export const subscriptionStartBodySchema = z.object({
  invitationToken: z.string().trim().optional(),
}).strict();
