import { z } from "zod";

/** Confirms the resource recorded before opening its destination. */
export const welcomeLinkSelectionResponseSchema = z.object({
  message: z.string().trim().min(1),
  welcomeLinkId: z.uuid(),
});
