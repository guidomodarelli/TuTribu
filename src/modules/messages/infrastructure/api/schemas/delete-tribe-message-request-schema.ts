import { z } from "zod";

/** Identifies a message through its tribe and ID. The actor comes from the session. */
export const deleteTribeMessageInputSchema = z.object({
  messageId: z.uuid(),
  tribeSlug: z.string().trim().min(1),
});
