import { browserTrpc } from "@/lib/trpc/browser-client";
import { readConfirmedMutation } from "@/lib/trpc/confirmed-mutation";
import { lessonCompletionResponseSchema } from "@/src/modules/courses/application/results/lesson-completion-public-dto-schema";
import { LESSON_COMPLETION_COPY } from "@/src/modules/courses/constants/lesson-completion-copy";

/** Confirms the lesson and the completion value before keeping the optimistic state. */
export function setLessonCompletionRequest(
  input: Parameters<typeof browserTrpc.courses.setLessonCompletion.mutate>[0]
) {
  return readConfirmedMutation(
    () => browserTrpc.courses.setLessonCompletion.mutate(input),
    lessonCompletionResponseSchema.refine(
      ({ completed, lessonId }) => completed === input.completed && lessonId.toLowerCase() === input.lessonId.toLowerCase()
    ),
    LESSON_COMPLETION_COPY.unconfirmed
  );
}
