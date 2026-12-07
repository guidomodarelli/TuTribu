import { z } from "zod";

/** Sets the desired value explicitly, so repeating the request cannot toggle it again. */
export const setLessonCompletionInputSchema = z.object({
  completed: z.boolean(),
  lessonId: z.uuid(),
  tribeSlug: z.string().trim().min(1),
});
