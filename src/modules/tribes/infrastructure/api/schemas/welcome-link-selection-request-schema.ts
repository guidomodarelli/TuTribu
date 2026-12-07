import { z } from "zod";

/** Identifies the welcome resource that the current member selected. */
export const recordWelcomeLinkSelectionInputSchema = z.object({
  tribeSlug: z.string().trim().min(1),
  welcomeLinkId: z.uuid(),
});
