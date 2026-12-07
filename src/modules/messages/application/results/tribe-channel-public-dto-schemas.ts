import { z } from "zod";

import type { TribeChannelResult } from "@/src/modules/messages/application/results/tribe-round-result";
import { TRIBE_CHANNEL_ACCESS_SCOPE } from "@/src/modules/messages/constants/message-round";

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
