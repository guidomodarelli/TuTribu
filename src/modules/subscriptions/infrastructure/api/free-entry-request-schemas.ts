import { z } from "zod";

/** Identifies the tribe whose entry option changes. */
export const selectFreeEntryInputSchema = z.object({
  tribeSlug: z.string().trim().min(1),
});

/** Explicitly sets the option to join without an invitation. */
export const setOpenFreeEntryInputSchema = selectFreeEntryInputSchema.extend({
  enabled: z.boolean(),
});
