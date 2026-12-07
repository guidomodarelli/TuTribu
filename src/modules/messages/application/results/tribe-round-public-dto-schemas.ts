import { z } from "zod";

import { tribeChannelSchema } from "./tribe-channel-public-dto-schemas";

import type {
  MessageFileResult,
  MessageMediaResult,
  MessagePollResult,
  TribeRoundAuthorResult,
  TribeRoundMessageResult,
  TribeRoundPaginationResult,
  TribeRoundPermissionsResult,
  TribeRoundReplyResult,
  TribeRoundResult,
} from "@/src/modules/messages/application/results/tribe-round-result";
import {
  MESSAGE_AUTHOR_ROLE,
  MESSAGE_MEDIA_KIND,
} from "@/src/modules/messages/constants/message-round";
import { VIDEO_PROVIDER } from "@/src/modules/shared/domain/value-objects/video-provider";

/**
 * Runtime contracts (allowlists) of the public tribe round DTOs: the JSON body
 * of `GET /api/tribes/[slug]/messages` and the round the tribe page hands to
 * the client `TribeRound`. `z.object` strips unknown keys, so the parsed value
 * is exactly what leaves the server; the browser adapter parses the same
 * schema with `safeParse` before using a response.
 */

const instantSchema = z.iso.datetime({ offset: true });
const countSchema = z.int().nonnegative();

/** Confirmation of an explicit or legacy change to a Fogón message pin. */
export const messagePinResponseSchema = z.object({
  isPinned: z.boolean(),
  message: z.string().min(1).optional(),
  pinnedAt: instantSchema.nullable(),
});

const tribeRoundAuthorSchema = z.object({
  avatarFallback: z.string(),
  id: z.string().min(1),
  image: z.string().nullable(),
  name: z.string(),
  role: z.enum(MESSAGE_AUTHOR_ROLE),
}) satisfies z.ZodType<TribeRoundAuthorResult>;

const tribeRoundReplySchema = z.object({
  author: tribeRoundAuthorSchema,
  content: z.string(),
  createdAt: instantSchema,
  id: z.string().min(1),
}) satisfies z.ZodType<TribeRoundReplyResult>;

const messagePollSchema = z.object({
  allowMultipleVotes: z.boolean(),
  id: z.string().min(1),
  options: z.array(
    z.object({
      id: z.string().min(1),
      percentage: z.number(),
      selectedByViewer: z.boolean(),
      text: z.string(),
      voteCount: countSchema,
    })
  ),
  totalVoteCount: countSchema,
  viewerHasVoted: z.boolean(),
}) satisfies z.ZodType<MessagePollResult>;

const messageMediaSchema = z.discriminatedUnion("kind", [
  z.object({
    altText: z.string(),
    id: z.string().min(1),
    kind: z.literal(MESSAGE_MEDIA_KIND.image),
    sortOrder: z.number(),
    url: z.string().min(1),
  }),
  z.object({
    externalId: z.string().min(1),
    id: z.string().min(1),
    kind: z.literal(MESSAGE_MEDIA_KIND.video),
    provider: z.enum(VIDEO_PROVIDER),
    sortOrder: z.number(),
    thumbnailResolved: z.boolean().optional(),
    thumbnailUrl: z.string().nullable().optional(),
  }),
]) satisfies z.ZodType<MessageMediaResult>;

const messageFileSchema = z.object({
  fileName: z.string(),
  fileSizeBytes: countSchema,
  id: z.string().min(1),
  mimeType: z.string(),
  sortOrder: z.number(),
}) satisfies z.ZodType<MessageFileResult>;

/** Confirmed changes to a message, including the target identifier. */
export const messageContentUpdateResponseSchema = z.object({
  content: z.string(),
  files: z.array(messageFileSchema).optional(),
  media: z.array(messageMediaSchema).optional(),
  message: z.string().min(1).optional(),
  messageId: z.string().min(1),
  poll: messagePollSchema.nullable().optional(),
  title: z.string(),
});

/** The stored date can be compared by instant even if its UTC offset changes. */
export const messageCreatedAtUpdateResponseSchema = z.object({
  createdAt: instantSchema,
  message: z.string().min(1).optional(),
});

/** A confirmed vote returns the poll with the viewer choices and aggregate counts. */
export const messagePollVoteResponseSchema = z.object({
  message: z.string().min(1).optional(),
  poll: messagePollSchema,
});

export type MessageContentUpdateResponse = z.infer<typeof messageContentUpdateResponseSchema>;

const tribeRoundMessageSchema = z.object({
  author: tribeRoundAuthorSchema,
  channel: tribeChannelSchema,
  content: z.string(),
  createdAt: instantSchema,
  files: z.array(messageFileSchema).optional(),
  hasLoadedReplies: z.boolean().optional(),
  id: z.string().min(1),
  isPinned: z.boolean().optional(),
  likeCount: countSchema,
  likedByViewer: z.boolean(),
  media: z.array(messageMediaSchema).optional(),
  permissions: z
    .object({
      canDelete: z.boolean(),
      canEdit: z.boolean(),
    })
    .optional(),
  pinnedAt: instantSchema.nullable().optional(),
  poll: messagePollSchema.nullable().optional(),
  replies: z.array(tribeRoundReplySchema),
  replyAuthorsPreview: z.array(tribeRoundAuthorSchema).optional(),
  replyCount: countSchema,
  title: z.string().nullable(),
}) satisfies z.ZodType<TribeRoundMessageResult>;

/** Publishing confirms either a saved message or a replay of the same original submission. */
export const messageCreationResponseSchema = z.union([
  z.object({
    message: z.string().min(1).optional(),
    replayed: z.literal(false).optional(),
    tribeMessage: tribeRoundMessageSchema,
  }),
  z.object({
    message: z.string().min(1).optional(),
    messageId: z.string().min(1).optional(),
    replayed: z.literal(true),
  }),
]);

const tribeRoundPaginationSchema = z.object({
  currentPage: z.int().positive(),
  hasNextPage: z.boolean(),
  hasPreviousPage: z.boolean(),
  pageSize: z.int().positive(),
}) satisfies z.ZodType<TribeRoundPaginationResult>;

const tribeRoundPermissionsSchema = z.object({
  canCreateMessage: z.boolean(),
  canEditMessageCreatedAt: z.boolean().optional(),
  canPinMessages: z.boolean().optional(),
  canReact: z.boolean(),
  canReply: z.boolean(),
  requiresAcademyToParticipate: z.boolean().optional(),
}) satisfies z.ZodType<TribeRoundPermissionsResult>;

/** One page of the round as the client `TribeRound` renders it. */
const tribeRoundSchema = z.object({
  activeChannelId: z.string().min(1).nullable(),
  channels: z.array(tribeChannelSchema),
  messages: z.array(tribeRoundMessageSchema),
  pagination: tribeRoundPaginationSchema,
  viewerPermissions: tribeRoundPermissionsSchema,
}) satisfies z.ZodType<TribeRoundResult>;

/** Body of `GET /api/tribes/[slug]/messages`. */
export const tribeRoundPageResponseSchema = z.object({
  round: tribeRoundSchema,
});

/** Body of every error response of the round routes: safe copy only. */
export const tribeRoundMessageResponseSchema = z.object({
  message: z.string(),
});

export type TribeRoundPageResponse = z.infer<typeof tribeRoundPageResponseSchema>;

/** Distinguishes a valid empty reply list from an incomplete response. */
export const tribeMessageRepliesResponseSchema = z.object({
  replies: z.array(tribeRoundReplySchema),
});

/** Confirms the saved reply before the optimistic row becomes permanent. */
export const tribeMessageReplyCreationResponseSchema = z.object({
  message: z.string().optional(),
  reply: tribeRoundReplySchema,
});

/** Validates the preview and total of the members who liked the message. */
export const tribeMessageLikersResponseSchema = z.object({
  likers: z.array(tribeRoundAuthorSchema),
  totalCount: countSchema,
}).refine(({ likers, totalCount }) => totalCount >= likers.length);
