import { z } from "zod";

const messageSchema = z.string().trim().min(1);

/** Confirms that the free membership option is current. */
export const selectFreeEntryResponseSchema = z.object({
  freeJoinIsCurrent: z.literal(true),
  message: messageSchema,
});

/** Returns the confirmed value of the entry setting. */
export const setOpenFreeEntryResponseSchema = z.object({
  openFreeJoinEnabled: z.boolean(),
  message: messageSchema,
});
