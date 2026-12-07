import { z } from "zod";

import { TRIBE_CHANNEL_NAME } from "@/src/modules/messages/constants/message-round";

const tribeSlugSchema = z.string().trim().min(1);

export const tribeChannelCreateInputSchema = z.object({
  tribeSlug: tribeSlugSchema,
  name: z.string().trim().min(TRIBE_CHANNEL_NAME.minLength).max(TRIBE_CHANNEL_NAME.maxLength),
  emoji: z.string().trim().min(1),
});

export const tribeChannelUpdateInputSchema = tribeChannelCreateInputSchema.extend({
  channelId: z.uuid(),
  sortOrder: z.int(),
});

export const tribeChannelDeletionInputSchema = z.object({
  tribeSlug: tribeSlugSchema,
  channelId: z.uuid(),
  targetChannelId: z.uuid().optional(),
});
