import { z } from "zod";

/** Confirms the completion value persisted for the requested lesson. */
export const lessonCompletionResponseSchema = z.object({
  completed: z.boolean(),
  lessonId: z.string().min(1),
  message: z.string().trim().min(1),
});
