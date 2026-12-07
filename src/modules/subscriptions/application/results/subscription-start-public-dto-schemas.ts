import { z } from "zod";

const CHECKOUT_URL_PROTOCOL = "https:";

/** Projects the checkout URL only when it uses the supported transport. */
export const subscriptionStartCheckoutSchema = z.object({
  checkoutUrl: z.url().refine((url) => new URL(url).protocol === CHECKOUT_URL_PROTOCOL),
}).strict();

/** Accepts a relative same-origin destination for an existing subscription. */
export const subscriptionStartAlreadySubscribedSchema = z.object({
  subscriptionUrl: z.string().regex(/^\/(?!\/|\\)[^\\\r\n]*$/),
}).strict();

/** Own safe failures include correlation without exposing causes or tokens. */
export const subscriptionStartErrorSchema = z.object({
  message: z.string().min(1),
  requestId: z.string().min(1),
}).strict();
