import { z } from "zod";

import type { LessonCommentResult } from "./course-results";

const lessonCommentSchema = z.object({
  authorId: z.string().min(1),
  authorImageUrl: z.string().nullable(),
  authorName: z.string(),
  canDelete: z.boolean(),
  content: z.string(),
  createdAt: z.iso.datetime({ offset: true }),
  id: z.uuid(),
  lessonId: z.uuid(),
}) satisfies z.ZodType<LessonCommentResult>;

const commentMessageSchema = z.string().trim().min(1);

/** A valid empty discussion still explicitly contains an empty comments list. */
export const lessonCommentsResponseSchema = z.object({ comments: z.array(lessonCommentSchema) });

/** Returns the new comment before the editor may clear the draft. */
export const createdLessonCommentResponseSchema = z.object({
  comment: lessonCommentSchema,
  message: commentMessageSchema,
});

/** Identifies which comment has been removed from the lesson. */
export const removedLessonCommentResponseSchema = z.object({
  commentId: z.uuid(),
  message: commentMessageSchema,
});
