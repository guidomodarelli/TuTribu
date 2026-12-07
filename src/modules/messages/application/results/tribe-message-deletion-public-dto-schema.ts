import { z } from "zod";

/** Identifies the deleted message in the response shown to the browser. */
export const tribeMessageDeletionResponseSchema = z.object({
  messageId: z.uuid(),
  message: z.string().trim().min(1),
});
