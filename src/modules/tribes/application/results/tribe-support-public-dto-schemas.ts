import { z } from "zod";

import { TRIBE_SUPPORT_CHANNEL, TRIBE_SUPPORT_LIMIT } from "@/src/modules/tribes/constants/tribe-support";
import type { TribeSupportSettings } from "@/src/modules/tribes/domain/repositories/tribe-support-repository";

const PHONE_FORMATTING_PATTERN = /[\s()-]/g;
const internationalPhoneSchema = z.e164();

/** Public support settings used by the WhatsApp link and by leaders editing it. */
const tribeSupportSettingsSchema = z.object({
  channel: z.enum(TRIBE_SUPPORT_CHANNEL),
  message: z.string().max(TRIBE_SUPPORT_LIMIT.messageMaxLength).nullable(),
  phoneNumber: z.string().refine((value) =>
    internationalPhoneSchema.safeParse(value.replace(PHONE_FORMATTING_PATTERN, "")).success
  ),
}) satisfies z.ZodType<TribeSupportSettings>;

export const tribeSupportReadSchema = z.object({ settings: tribeSupportSettingsSchema.nullable() });
export const tribeSupportMessageSchema = z.object({ message: z.string().trim().min(1) });
export const tribeSupportSaveSchema = tribeSupportMessageSchema.extend({
  settings: tribeSupportSettingsSchema,
});
