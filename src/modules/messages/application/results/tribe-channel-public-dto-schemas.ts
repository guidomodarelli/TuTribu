import { z } from "zod";

import type { TribeChannelResult } from "@/src/modules/messages/application/results/tribe-round-result";
import { TRIBE_CHANNEL_ACCESS_SCOPE, TRIBE_CHANNEL_MUTATION_STATUS } from "@/src/modules/messages/constants/message-round";

/** Public channel projection shared by the round and management operations. */
export const tribeChannelSchema = z.object({
  accessScope: z.enum(TRIBE_CHANNEL_ACCESS_SCOPE),
  emoji: z.string(),
  id: z.string().min(1),
  name: z.string(),
  slug: z.string().min(1),
  sortOrder: z.number(),
}) satisfies z.ZodType<TribeChannelResult>;

export const channelMessageResponseSchema = z.object({ message: z.string().trim().min(1) });

export const channelSaveResponseSchema = channelMessageResponseSchema.extend({
  channel: tribeChannelSchema,
});

/** Machine-readable business rejections shared by the channel editor and router. */
const channelMutationFailureSchema = channelMessageResponseSchema.extend({
  status: z.enum([
    TRIBE_CHANNEL_MUTATION_STATUS.channelHasMessages,
    TRIBE_CHANNEL_MUTATION_STATUS.duplicateSlug,
    TRIBE_CHANNEL_MUTATION_STATUS.forbidden,
    TRIBE_CHANNEL_MUTATION_STATUS.invalidChannel,
    TRIBE_CHANNEL_MUTATION_STATUS.invalidName,
    TRIBE_CHANNEL_MUTATION_STATUS.lastChannel,
    TRIBE_CHANNEL_MUTATION_STATUS.notFound,
  ]),
});

export const channelRpcCreateResponseSchema = z.discriminatedUnion("status", [
  channelSaveResponseSchema.extend({ status: z.literal(TRIBE_CHANNEL_MUTATION_STATUS.created) }),
  channelMutationFailureSchema,
]);

export const channelRpcUpdateResponseSchema = z.discriminatedUnion("status", [
  channelSaveResponseSchema.extend({ status: z.literal(TRIBE_CHANNEL_MUTATION_STATUS.updated) }),
  channelMutationFailureSchema,
]);

export const channelRpcDeleteResponseSchema = z.discriminatedUnion("status", [
  channelMessageResponseSchema.extend({
    status: z.enum([TRIBE_CHANNEL_MUTATION_STATUS.deleted, TRIBE_CHANNEL_MUTATION_STATUS.movedAndDeleted]),
  }),
  channelMutationFailureSchema,
]);
