import { z } from "zod";

import { LESSON_COMMENT_CONTENT } from "@/src/modules/courses/constants/courses";

const tribeSlugSchema = z.string().trim().min(1);

/** Identifies the thread of an existing lesson. */
export const listLessonCommentsInputSchema = z.object({
  lessonId: z.uuid(),
  tribeSlug: tribeSlugSchema,
});

/** Validates new comments with the same bounds as the use case. */
export const createLessonCommentInputSchema = listLessonCommentsInputSchema.extend({
  content: z.string().trim().min(LESSON_COMMENT_CONTENT.minLength).max(LESSON_COMMENT_CONTENT.maxLength),
});

/** Identifies a comment within the requested tribe. */
export const removeLessonCommentInputSchema = z.object({
  commentId: z.uuid(),
  tribeSlug: tribeSlugSchema,
});
