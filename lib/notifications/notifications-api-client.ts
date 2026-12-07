import { TRPCClientError } from "@trpc/client";
import type { z } from "zod";

import { browserTrpc, navigationTrpc } from "@/lib/trpc/browser-client";
import {
  notificationInboxSchema,
  notificationMarkReadResponseSchema,
  notificationMessageResponseSchema,
  notificationUnreadCountSchema,
  type NotificationInboxResponse,
} from "@/src/modules/notifications/application/results/notification-public-dto-schemas";

export type NotificationRequestResult<TData> =
  | ({ isSuccess: true } & TData)
  | { isSuccess: false; message: string | null };

/** Checks an RPC response before the browser applies it to the inbox. */
async function readNotificationRpc<TDto extends object>(
  request: () => Promise<TDto>,
  schema: z.ZodType<TDto>
): Promise<NotificationRequestResult<TDto>> {
  try {
    const dto = schema.safeParse(await request());
    return dto.success
      ? { ...dto.data, isSuccess: true }
      : { isSuccess: false, message: null };
  } catch (error) {
    const failure = notificationMessageResponseSchema.safeParse(
      error instanceof TRPCClientError && error.data ? error : null
    );
    return { isSuccess: false, message: failure.success ? failure.data.message : null };
  }
}

/** Loads the inbox and aborts obsolete requests. */
export async function fetchNotificationInboxRequest(input: {
  signal?: AbortSignal;
}): Promise<NotificationRequestResult<{ inbox: NotificationInboxResponse }>> {
  const result = await readNotificationRpc(
    () => browserTrpc.notifications.inbox.query(undefined, { signal: input.signal }),
    notificationInboxSchema
  );

  return result.isSuccess
    ? { isSuccess: true, inbox: { notifications: result.notifications, unreadCount: result.unreadCount } }
    : result;
}

/** Loads only the unread badge count and aborts obsolete requests. */
export function fetchUnreadNotificationCountRequest(input: {
  signal?: AbortSignal;
}): Promise<NotificationRequestResult<{ unreadCount: number }>> {
  return readNotificationRpc(
    () => browserTrpc.notifications.unreadCount.query(undefined, { signal: input.signal }),
    notificationUnreadCountSchema
  );
}

/** Marks the opened notification as read even when its link navigates away. */
export function markNotificationReadRequest(input: {
  notificationId: string;
}): Promise<NotificationRequestResult<{ unreadCount: number }>> {
  return readNotificationRpc(
    () => navigationTrpc.notifications.markRead.mutate(input),
    notificationMarkReadResponseSchema
  );
}

/** Marks all notifications of the signed-in recipient as read. */
export function markAllNotificationsReadRequest(): Promise<
  NotificationRequestResult<{ unreadCount: number }>
> {
  return readNotificationRpc(
    () => browserTrpc.notifications.markAllRead.mutate(),
    notificationMarkReadResponseSchema
  );
}
