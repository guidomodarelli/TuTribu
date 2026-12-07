import { z } from "zod";

import { VIDEO_PROVIDER } from "@/src/modules/shared/domain/value-objects/video-provider";
import { COURSE_ACCESS_REQUIREMENT } from "@/src/modules/courses/constants/courses";
import type { CourseModuleResult, CourseResult, LessonResult } from "./course-results";

const courseContentFields = {
  id: z.string().min(1),
  isActive: z.boolean(),
  sortOrder: z.number(),
  title: z.string(),
};
const messageSchema = z.string().optional();

const courseSchema = z.object({
  ...courseContentFields,
  accessRequirement: z.enum(COURSE_ACCESS_REQUIREMENT).default(COURSE_ACCESS_REQUIREMENT.membership),
  coverImageUrl: z.string().nullable().default(null),
  description: z.string().nullable().default(null),
}) satisfies z.ZodType<CourseResult>;

/** Confirms the saved course including its access requirement. */
export const savedCourseResponseSchema = z.object({
  course: courseSchema,
  message: messageSchema,
});

const moduleSchema = z.object({
  ...courseContentFields,
  courseId: z.string().min(1),
  unlockAfterDays: z.number().nullable().default(null),
}) satisfies z.ZodType<CourseModuleResult>;

const lessonSchema = z.object({
  ...courseContentFields,
  courseModuleId: z.string().min(1),
  description: z.string().nullable().default(null),
  externalVideoId: z.string().min(1),
  files: z.array(z.object({
    fileName: z.string(),
    fileSizeBytes: z.number().nonnegative(),
    id: z.string().min(1),
    mimeType: z.string(),
    sortOrder: z.number(),
  })).optional(),
  videoProvider: z.enum(VIDEO_PROVIDER),
}) satisfies z.ZodType<LessonResult>;

/** Confirms the saved module without replacing the lessons already in its tree. */
export const savedCourseModuleResponseSchema = z.object({
  courseModule: moduleSchema,
  message: messageSchema,
});

/** Confirms the saved lesson and its attachment metadata. */
export const savedCourseLessonResponseSchema = z.object({
  lesson: lessonSchema,
  message: messageSchema,
});

/** Confirms the identity of a module or lesson removed from the course. */
export const removedCourseContentResponseSchema = z.object({
  deletedId: z.string().min(1),
  message: messageSchema,
});
