import { z } from "zod";

const directUploadReservationSchema = z.object({
  assetId: z.string().min(1),
  uploadUrl: z.url({ protocol: /^https$/ }),
});

/** A signed file upload requires the URL and every header returned by storage. */
export const fileUploadReservationSchema = directUploadReservationSchema.extend({
  uploadHeaders: z.record(z.string(), z.string()),
});

/** A Fogón image reservation identifies both TuTribu's asset and the storage image. */
export const messageImageUploadReservationSchema = directUploadReservationSchema.extend({
  imageId: z.string().min(1),
});
