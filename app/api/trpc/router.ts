import { initTRPC, TRPCError } from "@trpc/server";
import { channelRpcCreateResponseSchema, channelRpcDeleteResponseSchema, channelRpcUpdateResponseSchema } from "@/src/modules/messages/application/results/tribe-channel-public-dto-schemas";
import { MESSAGE_MUTATION_STATUS, TRIBE_CHANNEL_MUTATION_STATUS } from "@/src/modules/messages/constants/message-round";
import {
  TRIBE_CHANNEL_MUTATION_MESSAGE,
  TRIBE_NOT_FOUND_FOR_CHANNEL_CREATION_MESSAGE,
  TRIBE_CHANNEL_UNAUTHORIZED_MESSAGE,
} from "@/src/modules/messages/constants/tribe-channel-response";
import {
  tribeChannelCreateInputSchema,
  tribeChannelDeletionInputSchema,
  tribeChannelUpdateInputSchema,
} from "@/src/modules/messages/infrastructure/api/schemas/tribe-channel-request-schemas";
import type { MessageDeletionResult } from "@/src/modules/messages/application/results/message-mutation-result";
import { tribeMessageDeletionResponseSchema } from "@/src/modules/messages/application/results/tribe-message-deletion-public-dto-schema";
import { TRIBE_MESSAGE_DELETION_COPY } from "@/src/modules/messages/constants/tribe-message-deletion";
import { deleteTribeMessageInputSchema } from "@/src/modules/messages/infrastructure/api/schemas/delete-tribe-message-request-schema";
import {
  createdLessonCommentResponseSchema,
  lessonCommentsResponseSchema,
  removedLessonCommentResponseSchema,
} from "@/src/modules/courses/application/results/lesson-comment-public-dto-schemas";
import { lessonCompletionResponseSchema } from "@/src/modules/courses/application/results/lesson-completion-public-dto-schema";
import type { LessonCompletionResult } from "@/src/modules/courses/application/results/course-results";
import { LESSON_COMPLETION_COPY } from "@/src/modules/courses/constants/lesson-completion-copy";
import { setLessonCompletionInputSchema } from "@/src/modules/courses/infrastructure/api/lesson-completion-request-schema";
import { COURSE_ENGAGEMENT_STATUS, COURSE_MUTATION_STATUS } from "@/src/modules/courses/constants/courses";
import { LESSON_COMMENT_COPY } from "@/src/modules/courses/constants/lesson-comment-copy";
import {
  createLessonCommentInputSchema,
  listLessonCommentsInputSchema,
  removeLessonCommentInputSchema,
} from "@/src/modules/courses/infrastructure/api/lesson-comment-request-schemas";
import { z } from "zod";

import { notificationInboxSchema, notificationMarkReadResponseSchema, notificationUnreadCountSchema } from "@/src/modules/notifications/application/results/notification-public-dto-schemas";
import { NOTIFICATION_MUTATION_STATUS } from "@/src/modules/notifications/constants/notifications";
import { notificationRouteParamsSchema } from "@/src/modules/notifications/infrastructure/api/notification-request-schemas";
import { NOTIFICATION_ROUTE_RESPONSE } from "@/src/modules/notifications/infrastructure/api/notification-route-http";
import type {
  TribeInvitationCreationResult,
  TribeInvitationSubscriptionAssociationUpdateResult,
} from "@/src/modules/tribes/application/results/tribe-invitation-result";
import {
  TRIBE_INVITATION_CREATION_COPY,
  TRIBE_INVITATION_EDIT_COPY,
  TRIBE_INVITATION_REVOCATION_COPY,
  TRIBE_INVITATION_STATUS,
} from "@/src/modules/tribes/constants/tribe-invitations";
import {
  createTribeInvitationInputSchema,
  editTribeInvitationPlanInputSchema,
  editTribeInvitationReferralInputSchema,
  revokeTribeInvitationInputSchema,
} from "@/src/modules/tribes/infrastructure/api/schemas/tribe-invitation-request-schema";
import {
  tribeInvitationCreationResponseSchema,
  tribeInvitationEditResponseSchema,
  tribeInvitationRevocationResponseSchema,
} from "@/src/modules/tribes/application/results/tribe-invitation-public-dto-schemas";
import { selectFreeEntryResponseSchema, setOpenFreeEntryResponseSchema } from "@/src/modules/subscriptions/application/results/free-entry-public-dto-schemas";
import { FREE_ENTRY_COPY } from "@/src/modules/subscriptions/constants/free-entry";
import { selectFreeEntryInputSchema, setOpenFreeEntryInputSchema } from "@/src/modules/subscriptions/infrastructure/api/free-entry-request-schemas";
import { currentSubscriptionPriceResponseSchema } from "@/src/modules/subscriptions/application/results/current-subscription-price-public-dto-schema";
import type { TribeFreeJoinMutationResult, TribeSubscriptionPriceMutationResult } from "@/src/modules/subscriptions/application/results/tribe-subscription-price-result";
import { CURRENT_SUBSCRIPTION_PRICE_COPY } from "@/src/modules/subscriptions/constants/current-subscription-price";
import { selectCurrentSubscriptionPriceInputSchema } from "@/src/modules/subscriptions/infrastructure/api/current-subscription-price-request-schema";
import { mercadoPagoAccountLabelResponseSchema } from "@/src/modules/subscriptions/application/results/mercado-pago-account-label-public-dto-schemas";
import { MERCADO_PAGO_ACCOUNT_LABEL_COPY } from "@/src/modules/subscriptions/constants/mercado-pago-account-label";
import { TRIBE_SUBSCRIPTION_PRICE_STATUS, TRIBE_SUBSCRIPTION_PRODUCT_KEY } from "@/src/modules/subscriptions/constants/subscriptions";
import type { TribePaymentIntegrationResult } from "@/src/modules/subscriptions/domain/repositories/tribe-payment-integration-repository";
import { updateMercadoPagoAccountLabelInputSchema } from "@/src/modules/subscriptions/infrastructure/api/mercado-pago-account-label-request-schema";
import { welcomeLinkSelectionResponseSchema } from "@/src/modules/tribes/application/results/welcome-link-selection-public-dto-schema";
import { TRIBE_WELCOME_SELECTION_STATUS } from "@/src/modules/tribes/constants/tribe-welcome";
import { WELCOME_LINK_SELECTION_COPY } from "@/src/modules/tribes/constants/welcome-link-selection";
import { recordWelcomeLinkSelectionInputSchema } from "@/src/modules/tribes/infrastructure/api/schemas/welcome-link-selection-request-schema";
import { resolvePublicAppBaseUrl } from "@/src/modules/shared/infrastructure/backend/public-app-base-url";
import type { createRequestModules } from "@/src/modules/setup";

type RequestModules = Awaited<ReturnType<typeof createRequestModules>>;

export type TrpcRequestContext = {
  authenticatedMemberId: string | null;
  channels: Pick<RequestModules["messages"]["useCases"], "createTribeChannel" | "updateTribeChannel" | "deleteTribeChannel">;
  courses: Pick<
    RequestModules["courses"]["useCases"],
    "createLessonComment" | "deleteLessonComment" | "listLessonComments" | "setLessonCompletion"
  >;
  messages: Pick<RequestModules["messages"]["useCases"], "deleteTribeMessage">;
  originAllowed: boolean;
  revalidateTribeRound: (tribeSlug: string) => void;
  revalidateStoryAbout: (tribeSlug: string) => void;
  subscriptions: Pick<
    RequestModules["subscriptions"]["useCases"],
    | "makeTribeSubscriptionPriceCurrent"
    | "setTribeFreeJoinAsCurrent"
    | "setTribeOpenFreeJoin"
    | "updateTribePaymentIntegrationAccountLabel"
  >;
  tribes: Pick<
    RequestModules["tribes"]["useCases"],
    | "createTribeInvitation"
    | "recordTribeWelcomeSelection"
    | "revokeTribeInvitation"
    | "updateTribeInvitationReferralMetadata"
    | "updateTribeInvitationSubscriptionAssociation"
  >;
  notifications: Pick<RequestModules["notifications"]["useCases"], "getNotificationInbox" | "getUnreadNotificationCount" | "markAllNotificationsRead" | "markNotificationRead">;
};

const TRPC_RESPONSE_MESSAGE: Partial<Record<TRPCError["code"], string>> = {
  BAD_REQUEST: "No pudimos procesar la solicitud.",
  FORBIDDEN: "No pudimos autorizar esta acción desde ese origen.",
  INTERNAL_SERVER_ERROR: "No pudimos completar la solicitud. Intentá de nuevo.",
  METHOD_NOT_SUPPORTED: "Esta acción no está disponible.",
  NOT_FOUND: "No encontramos la acción solicitada.",
  UNAUTHORIZED: NOTIFICATION_ROUTE_RESPONSE.unauthorizedMessage,
} as const;

const CHANNEL_PROCEDURE_PREFIX = "channels.";
const INVITATION_EXISTING_LINK_ERRORS = {
  FORBIDDEN: TRIBE_INVITATION_CREATION_COPY.forbidden,
  NOT_FOUND: TRIBE_INVITATION_REVOCATION_COPY.notFound,
  UNAUTHORIZED: TRIBE_INVITATION_CREATION_COPY.unauthorized,
} as const;

const INVITATION_RPC_MESSAGES: Partial<Record<string, Partial<Record<TRPCError["code"], string>>>> = {
  "invitations.create": {
    BAD_REQUEST: "Revisá el plan asociado y los datos opcionales de la invitación.",
    CONFLICT: TRIBE_INVITATION_CREATION_COPY.planUnavailable,
    FORBIDDEN: TRIBE_INVITATION_CREATION_COPY.forbidden,
    NOT_FOUND: TRIBE_INVITATION_CREATION_COPY.notFound,
    UNAUTHORIZED: TRIBE_INVITATION_CREATION_COPY.unauthorized,
  },
  "invitations.editPlan": {
    ...INVITATION_EXISTING_LINK_ERRORS,
    BAD_REQUEST: TRIBE_INVITATION_EDIT_COPY.invalidPlan,
  },
  "invitations.editReferral": {
    ...INVITATION_EXISTING_LINK_ERRORS,
    BAD_REQUEST: TRIBE_INVITATION_EDIT_COPY.invalidReferral,
  },
  "invitations.revoke": INVITATION_EXISTING_LINK_ERRORS,
};

type InvitationCreationFailureCode = Exclude<
  TribeInvitationCreationResult,
  { status: typeof TRIBE_INVITATION_STATUS.created }
>["status"];

/** Retains the unsuccessful invitation outcome for server-side diagnostics. */
class InvitationCreationError extends Error {
  override name = "InvitationCreationError";

  constructor(readonly code: InvitationCreationFailureCode) {
    super("Tribe invitation creation was rejected");
  }
}

const INVITATION_ERROR_CODE: Partial<Record<
  InvitationCreationFailureCode,
  TRPCError["code"]
>> = {
  [TRIBE_INVITATION_STATUS.forbidden]: "FORBIDDEN",
  [TRIBE_INVITATION_STATUS.invalid]: "BAD_REQUEST",
  [TRIBE_INVITATION_STATUS.invalidAssociation]: "BAD_REQUEST",
  [TRIBE_INVITATION_STATUS.invalidReferralMetadata]: "BAD_REQUEST",
  [TRIBE_INVITATION_STATUS.notFound]: "NOT_FOUND",
  [TRIBE_INVITATION_STATUS.planUnavailable]: "CONFLICT",
};

type InvitationEditFailureCode = Exclude<
  TribeInvitationSubscriptionAssociationUpdateResult,
  { status: typeof TRIBE_INVITATION_STATUS.updated }
>["status"];

/** Keeps the business rejection available to the server diagnostic boundary. */
class InvitationEditError extends Error {
  override name = "InvitationEditError";

  constructor(readonly code: InvitationEditFailureCode) {
    super("Tribe invitation edit was rejected");
  }
}

/** Returns the saved row or translates an edit rejection to its transport status. */
function confirmInvitationEdit(
  result: TribeInvitationSubscriptionAssociationUpdateResult,
  message: string
) {
  if (result.status !== TRIBE_INVITATION_STATUS.updated) {
    throw new TRPCError({
      code: INVITATION_ERROR_CODE[result.status] ?? "INTERNAL_SERVER_ERROR",
      cause: new InvitationEditError(result.status),
    });
  }
  return { invitation: result.invitation, message };
}

const MERCADO_PAGO_ACCOUNT_LABEL_PROCEDURE = "subscriptions.updateAccountLabel";
const MERCADO_PAGO_ACCOUNT_LABEL_RPC_MESSAGE: Partial<Record<TRPCError["code"], string>> = {
  BAD_REQUEST: MERCADO_PAGO_ACCOUNT_LABEL_COPY.invalidInput,
  FORBIDDEN: MERCADO_PAGO_ACCOUNT_LABEL_COPY.forbidden,
  INTERNAL_SERVER_ERROR: MERCADO_PAGO_ACCOUNT_LABEL_COPY.unexpected,
  NOT_FOUND: MERCADO_PAGO_ACCOUNT_LABEL_COPY.notFound,
  UNAUTHORIZED: MERCADO_PAGO_ACCOUNT_LABEL_COPY.unauthorized,
};

const ACCOUNT_LABEL_CONFIRMATION_MISSING = "account_label_confirmation_missing";
type AccountLabelFailureCode =
  | Exclude<TribePaymentIntegrationResult["status"], typeof TRIBE_SUBSCRIPTION_PRICE_STATUS.updated>
  | typeof ACCOUNT_LABEL_CONFIRMATION_MISSING;

/** Preserves the business outcome or a missing save confirmation for diagnostics. */
class AccountLabelUpdateError extends Error {
  override name = "AccountLabelUpdateError";

  constructor(readonly code: AccountLabelFailureCode) {
    super("Mercado Pago account label update was not confirmed");
  }
}

const ACCOUNT_LABEL_RPC_FAILURE: Record<AccountLabelFailureCode, TRPCError["code"]> = {
  [TRIBE_SUBSCRIPTION_PRICE_STATUS.connected]: "INTERNAL_SERVER_ERROR",
  [TRIBE_SUBSCRIPTION_PRICE_STATUS.forbidden]: "FORBIDDEN",
  [TRIBE_SUBSCRIPTION_PRICE_STATUS.invalidInput]: "BAD_REQUEST",
  [TRIBE_SUBSCRIPTION_PRICE_STATUS.notFound]: "NOT_FOUND",
  [ACCOUNT_LABEL_CONFIRMATION_MISSING]: "INTERNAL_SERVER_ERROR",
};

/** Maps the own use case to the alias confirmation advertised by the router. */
function confirmAccountLabelUpdate(result: TribePaymentIntegrationResult) {
  if (result.status === TRIBE_SUBSCRIPTION_PRICE_STATUS.updated && result.account) {
    return { account: result.account, message: MERCADO_PAGO_ACCOUNT_LABEL_COPY.updated };
  }

  const reason = result.status === TRIBE_SUBSCRIPTION_PRICE_STATUS.updated
    ? ACCOUNT_LABEL_CONFIRMATION_MISSING
    : result.status;
  throw new TRPCError({ code: ACCOUNT_LABEL_RPC_FAILURE[reason], cause: new AccountLabelUpdateError(reason) });
}

const CURRENT_SUBSCRIPTION_PRICE_PROCEDURE = "subscriptions.selectCurrentPrice";
const CURRENT_SUBSCRIPTION_PRICE_RPC_MESSAGE: Partial<Record<TRPCError["code"], string>> = {
  BAD_REQUEST: CURRENT_SUBSCRIPTION_PRICE_COPY.invalidInput,
  FORBIDDEN: CURRENT_SUBSCRIPTION_PRICE_COPY.forbidden,
  INTERNAL_SERVER_ERROR: CURRENT_SUBSCRIPTION_PRICE_COPY.unexpected,
  NOT_FOUND: CURRENT_SUBSCRIPTION_PRICE_COPY.notFound,
  UNAUTHORIZED: CURRENT_SUBSCRIPTION_PRICE_COPY.unauthorized,
};

const CURRENT_PRICE_CONFIRMATION_MISSING = "current_price_confirmation_missing";
type CurrentPriceFailureCode =
  | Exclude<TribeSubscriptionPriceMutationResult["status"], typeof TRIBE_SUBSCRIPTION_PRICE_STATUS.current>
  | typeof CURRENT_PRICE_CONFIRMATION_MISSING;

/** Preserves the selection outcome for diagnostics at the transport boundary. */
class CurrentPriceSelectionError extends Error {
  override name = "CurrentPriceSelectionError";

  constructor(readonly code: CurrentPriceFailureCode) {
    super("Current subscription price selection was not confirmed");
  }
}

const CURRENT_PRICE_RPC_FAILURE: Partial<Record<CurrentPriceFailureCode, TRPCError["code"]>> = {
  [TRIBE_SUBSCRIPTION_PRICE_STATUS.forbidden]: "FORBIDDEN",
  [TRIBE_SUBSCRIPTION_PRICE_STATUS.invalidInput]: "BAD_REQUEST",
  [TRIBE_SUBSCRIPTION_PRICE_STATUS.notFound]: "NOT_FOUND",
};

/** Only a confirmed price with a known product can change the current selection. */
function confirmCurrentPriceSelection(result: TribeSubscriptionPriceMutationResult) {
  if (result.status === TRIBE_SUBSCRIPTION_PRICE_STATUS.current &&
    result.price.isCurrent && result.price.productKey) {
    return {
      message: CURRENT_SUBSCRIPTION_PRICE_COPY.updated,
      price: { id: result.price.id, isCurrent: true as const, productKey: result.price.productKey },
    };
  }

  const reason = result.status === TRIBE_SUBSCRIPTION_PRICE_STATUS.current
    ? CURRENT_PRICE_CONFIRMATION_MISSING
    : result.status;
  throw new TRPCError({
    code: CURRENT_PRICE_RPC_FAILURE[reason] ?? "INTERNAL_SERVER_ERROR",
    cause: new CurrentPriceSelectionError(reason),
  });
}

const REMOVE_TRIBE_MESSAGE_PROCEDURE = "messages.remove";
const REMOVE_TRIBE_MESSAGE_RPC_MESSAGE: Partial<Record<TRPCError["code"], string>> = {
  BAD_REQUEST: TRIBE_MESSAGE_DELETION_COPY.invalid,
  FORBIDDEN: TRIBE_MESSAGE_DELETION_COPY.forbidden,
  INTERNAL_SERVER_ERROR: TRIBE_MESSAGE_DELETION_COPY.unexpected,
  NOT_FOUND: TRIBE_MESSAGE_DELETION_COPY.notFound,
  UNAUTHORIZED: TRIBE_MESSAGE_DELETION_COPY.unauthorized,
};

type TribeMessageDeletionFailureCode = Exclude<
  MessageDeletionResult["status"],
  typeof MESSAGE_MUTATION_STATUS.deleted
>;

/** Retains the business reason when the member cannot delete the selected message. */
class TribeMessageDeletionError extends Error {
  override name = "TribeMessageDeletionError";

  constructor(readonly code: TribeMessageDeletionFailureCode) {
    super("Tribe message deletion was rejected");
  }
}

const SUBSCRIPTION_RPC_MESSAGES: Partial<Record<string, Partial<Record<TRPCError["code"], string>>>> = {
  [MERCADO_PAGO_ACCOUNT_LABEL_PROCEDURE]: MERCADO_PAGO_ACCOUNT_LABEL_RPC_MESSAGE,
  [CURRENT_SUBSCRIPTION_PRICE_PROCEDURE]: CURRENT_SUBSCRIPTION_PRICE_RPC_MESSAGE,
  "subscriptions.selectFreeEntry": {
    BAD_REQUEST: FREE_ENTRY_COPY.invalid,
    FORBIDDEN: FREE_ENTRY_COPY.forbidden,
    INTERNAL_SERVER_ERROR: FREE_ENTRY_COPY.currentUnexpected,
    NOT_FOUND: FREE_ENTRY_COPY.notFound,
    UNAUTHORIZED: FREE_ENTRY_COPY.unauthorized,
  },
  "subscriptions.setOpenFreeEntry": {
    BAD_REQUEST: FREE_ENTRY_COPY.invalid,
    FORBIDDEN: FREE_ENTRY_COPY.openJoinForbidden,
    INTERNAL_SERVER_ERROR: FREE_ENTRY_COPY.openJoinUnexpected,
    NOT_FOUND: FREE_ENTRY_COPY.notFound,
    UNAUTHORIZED: FREE_ENTRY_COPY.unauthorized,
  },
};

type FreeEntryFailureCode = Exclude<TribeFreeJoinMutationResult["status"], typeof TRIBE_SUBSCRIPTION_PRICE_STATUS.current>;

/** Retains the domain reason if a free entry setting is rejected. */
class FreeEntryUpdateError extends Error {
  override name = "FreeEntryUpdateError";

  constructor(readonly code: FreeEntryFailureCode) {
    super("Free entry update was rejected");
  }
}

/** Gates every confirmation and cache invalidation on a successful write. */
function assertFreeEntryUpdated(result: TribeFreeJoinMutationResult) {
  if (result.status !== TRIBE_SUBSCRIPTION_PRICE_STATUS.current) {
    throw new TRPCError({
      code: result.status === TRIBE_SUBSCRIPTION_PRICE_STATUS.notFound ? "NOT_FOUND" : "FORBIDDEN",
      cause: new FreeEntryUpdateError(result.status),
    });
  }
}

const WELCOME_LINK_SELECTION_PROCEDURE = "welcome.selectLink";
const WELCOME_LINK_SELECTION_RPC_MESSAGE: Partial<Record<TRPCError["code"], string>> = {
  BAD_REQUEST: WELCOME_LINK_SELECTION_COPY.invalidPayload,
  FORBIDDEN: WELCOME_LINK_SELECTION_COPY.forbidden,
  NOT_FOUND: WELCOME_LINK_SELECTION_COPY.invalidLink,
  UNAUTHORIZED: WELCOME_LINK_SELECTION_COPY.unauthorized,
};

type WelcomeSelectionFailureCode =
  | typeof TRIBE_WELCOME_SELECTION_STATUS.forbidden
  | typeof TRIBE_WELCOME_SELECTION_STATUS.invalidLink;

/** Retains the reason a Welcome resource could not be recorded. */
class WelcomeSelectionError extends Error {
  override name = "WelcomeSelectionError";

  constructor(readonly code: WelcomeSelectionFailureCode) {
    super("Welcome link selection was rejected");
  }
}

const LESSON_COMMENTS_PROCEDURE_PREFIX = "courses.comments.";
const LESSON_COMMENT_RPC_MESSAGES: Partial<Record<TRPCError["code"], string>> = {
  BAD_REQUEST: LESSON_COMMENT_COPY.invalid,
  FORBIDDEN: LESSON_COMMENT_COPY.forbidden,
  NOT_FOUND: LESSON_COMMENT_COPY.notFound,
  UNAUTHORIZED: LESSON_COMMENT_COPY.unauthorized,
};
const LESSON_COMMENT_RPC_REJECTIONS = {
  [COURSE_MUTATION_STATUS.forbidden]: "FORBIDDEN",
  [COURSE_MUTATION_STATUS.invalidInput]: "BAD_REQUEST",
  [COURSE_MUTATION_STATUS.notFound]: "NOT_FOUND",
} as const;

type LessonCommentFailureCode = keyof typeof LESSON_COMMENT_RPC_REJECTIONS;

/** The cause keeps the course discussion rejection available for diagnostics. */
class LessonCommentError extends Error {
  override name = "LessonCommentError";

  constructor(readonly code: LessonCommentFailureCode) {
    super("Lesson comment operation was rejected");
  }
}

function rejectLessonComment(code: LessonCommentFailureCode): never {
  throw new TRPCError({ code: LESSON_COMMENT_RPC_REJECTIONS[code], cause: new LessonCommentError(code) });
}

const LESSON_COMPLETION_PROCEDURE = "courses.setLessonCompletion";
const LESSON_COMPLETION_RPC_MESSAGE: Partial<Record<TRPCError["code"], string>> = {
  BAD_REQUEST: LESSON_COMPLETION_COPY.invalid,
  FORBIDDEN: LESSON_COMPLETION_COPY.forbidden,
  NOT_FOUND: LESSON_COMPLETION_COPY.notFound,
  UNAUTHORIZED: LESSON_COMPLETION_COPY.unauthorized,
};

type LessonCompletionFailureCode = Exclude<
  LessonCompletionResult["status"],
  typeof COURSE_ENGAGEMENT_STATUS.completed | typeof COURSE_ENGAGEMENT_STATUS.uncompleted
>;

/** Preserves a denied or missing lesson in server diagnostics. */
class LessonCompletionError extends Error {
  override name = "LessonCompletionError";

  constructor(readonly code: LessonCompletionFailureCode) {
    super("Lesson completion update was rejected");
  }
}

const trpc = initTRPC.context<TrpcRequestContext>().create({
  errorFormatter({ error, path, shape }) {
    const invitationMessage = path ? INVITATION_RPC_MESSAGES[path]?.[error.code] : undefined;
    const channelMessage = path?.startsWith(CHANNEL_PROCEDURE_PREFIX) && error.code === "UNAUTHORIZED"
      ? TRIBE_CHANNEL_UNAUTHORIZED_MESSAGE
      : undefined;
    const messageRemovalCopy = path === REMOVE_TRIBE_MESSAGE_PROCEDURE
      ? REMOVE_TRIBE_MESSAGE_RPC_MESSAGE[error.code]
      : undefined;
    const subscriptionMessage = path ? SUBSCRIPTION_RPC_MESSAGES[path]?.[error.code] : undefined;
    const welcomeSelectionMessage = path === WELCOME_LINK_SELECTION_PROCEDURE
      ? WELCOME_LINK_SELECTION_RPC_MESSAGE[error.code]
      : undefined;
    const lessonCommentMessage = path?.startsWith(LESSON_COMMENTS_PROCEDURE_PREFIX)
      ? LESSON_COMMENT_RPC_MESSAGES[error.code]
      : undefined;
    const lessonCompletionMessage = path === LESSON_COMPLETION_PROCEDURE
      ? LESSON_COMPLETION_RPC_MESSAGE[error.code]
      : undefined;
    const message = error.code === "NOT_FOUND" && path === "notifications.markRead"
      ? NOTIFICATION_ROUTE_RESPONSE.notificationNotFoundMessage
      : invitationMessage ?? channelMessage ?? subscriptionMessage ?? messageRemovalCopy ?? lessonCommentMessage ?? welcomeSelectionMessage ?? lessonCompletionMessage ?? TRPC_RESPONSE_MESSAGE[error.code] ?? TRPC_RESPONSE_MESSAGE.INTERNAL_SERVER_ERROR;

    return {
      code: shape.code,
      message,
      data: { code: shape.data.code, httpStatus: shape.data.httpStatus },
    };
  },
});

const memberProcedure = trpc.procedure.use(({ ctx, next }) => {
  if (!ctx.authenticatedMemberId) throw new TRPCError({ code: "UNAUTHORIZED" });
  return next({ ctx: { authenticatedMemberId: ctx.authenticatedMemberId } });
});

const memberMutation = memberProcedure.use(({ ctx, next }) => {
  if (!ctx.originAllowed) throw new TRPCError({ code: "FORBIDDEN" });
  return next();
});

/** Procedures used by the signed-in browser UI. */
export const appRouter = trpc.router({
  channels: trpc.router({
    create: memberMutation
      .input(tribeChannelCreateInputSchema)
      .output(channelRpcCreateResponseSchema)
      .mutation(async ({ ctx, input }) => {
        const result = await ctx.channels.createTribeChannel(input);
        if (result.status === TRIBE_CHANNEL_MUTATION_STATUS.created) ctx.revalidateTribeRound(input.tribeSlug);
        const message = result.status === TRIBE_CHANNEL_MUTATION_STATUS.notFound
          ? TRIBE_NOT_FOUND_FOR_CHANNEL_CREATION_MESSAGE
          : TRIBE_CHANNEL_MUTATION_MESSAGE[result.status];
        return { ...result, message };
      }),
    update: memberMutation
      .input(tribeChannelUpdateInputSchema)
      .output(channelRpcUpdateResponseSchema)
      .mutation(async ({ ctx, input }) => {
        const result = await ctx.channels.updateTribeChannel(input);
        if (result.status === TRIBE_CHANNEL_MUTATION_STATUS.updated) ctx.revalidateTribeRound(input.tribeSlug);
        return { ...result, message: TRIBE_CHANNEL_MUTATION_MESSAGE[result.status] };
      }),
    remove: memberMutation
      .input(tribeChannelDeletionInputSchema)
      .output(channelRpcDeleteResponseSchema)
      .mutation(async ({ ctx, input }) => {
        const result = await ctx.channels.deleteTribeChannel(input);
        if (result.status === TRIBE_CHANNEL_MUTATION_STATUS.deleted ||
          result.status === TRIBE_CHANNEL_MUTATION_STATUS.movedAndDeleted) {
          ctx.revalidateTribeRound(input.tribeSlug);
        }
        return { ...result, message: TRIBE_CHANNEL_MUTATION_MESSAGE[result.status] };
      }),
  }),
  courses: trpc.router({
    setLessonCompletion: memberMutation
      .input(setLessonCompletionInputSchema)
      .output(lessonCompletionResponseSchema)
      .mutation(async ({ ctx, input }) => {
        const result = await ctx.courses.setLessonCompletion(input);
        if (result.status === COURSE_MUTATION_STATUS.forbidden || result.status === COURSE_MUTATION_STATUS.notFound) {
          throw new TRPCError({
            code: result.status === COURSE_MUTATION_STATUS.notFound ? "NOT_FOUND" : "FORBIDDEN",
            cause: new LessonCompletionError(result.status),
          });
        }

        return {
          completed: result.status === COURSE_ENGAGEMENT_STATUS.completed,
          lessonId: input.lessonId,
          message: LESSON_COMPLETION_COPY.saved,
        };
      }),
    comments: trpc.router({
      list: memberProcedure
        .input(listLessonCommentsInputSchema)
        .output(lessonCommentsResponseSchema)
        .query(async ({ ctx, input }) => {
          const result = await ctx.courses.listLessonComments(input);
          if (result.status !== COURSE_ENGAGEMENT_STATUS.ok) rejectLessonComment(result.status);
          return { comments: result.comments };
        }),
      create: memberMutation
        .input(createLessonCommentInputSchema)
        .output(createdLessonCommentResponseSchema)
        .mutation(async ({ ctx, input }) => {
          const result = await ctx.courses.createLessonComment(input);
          if (result.status !== COURSE_MUTATION_STATUS.created) rejectLessonComment(result.status);
          return { comment: result.comment, message: LESSON_COMMENT_COPY.published };
        }),
      remove: memberMutation
        .input(removeLessonCommentInputSchema)
        .output(removedLessonCommentResponseSchema)
        .mutation(async ({ ctx, input }) => {
          const result = await ctx.courses.deleteLessonComment(input);
          if (result.status !== COURSE_MUTATION_STATUS.deleted) rejectLessonComment(result.status);
          return { commentId: input.commentId, message: LESSON_COMMENT_COPY.removed };
        }),
    }),
  }),
  invitations: trpc.router({
    create: memberMutation
      .input(createTribeInvitationInputSchema)
      .output(tribeInvitationCreationResponseSchema)
      .mutation(async ({ ctx, input }) => {
        const result = await ctx.tribes.createTribeInvitation({
          ...input,
          baseUrl: resolvePublicAppBaseUrl(),
        });

        if (result.status !== TRIBE_INVITATION_STATUS.created) {
          throw new TRPCError({
            code: INVITATION_ERROR_CODE[result.status] ?? "INTERNAL_SERVER_ERROR",
            cause: new InvitationCreationError(result.status),
          });
        }

        return {
          invitation: result.invitation,
          invitationUrl: result.invitationUrl,
          message: TRIBE_INVITATION_CREATION_COPY.created,
        };
      }),
    editPlan: memberMutation
      .input(editTribeInvitationPlanInputSchema)
      .output(tribeInvitationEditResponseSchema)
      .mutation(async ({ ctx, input }) => {
        const result = await ctx.tribes.updateTribeInvitationSubscriptionAssociation({
          ...input,
          baseUrl: resolvePublicAppBaseUrl(),
        });

        return confirmInvitationEdit(result, TRIBE_INVITATION_EDIT_COPY.planUpdated);
      }),
    editReferral: memberMutation
      .input(editTribeInvitationReferralInputSchema)
      .output(tribeInvitationEditResponseSchema)
      .mutation(async ({ ctx, input }) => {
        const result = await ctx.tribes.updateTribeInvitationReferralMetadata({
          ...input,
          baseUrl: resolvePublicAppBaseUrl(),
        });

        return confirmInvitationEdit(result, TRIBE_INVITATION_EDIT_COPY.referralUpdated);
      }),
    revoke: memberMutation
      .input(revokeTribeInvitationInputSchema)
      .output(tribeInvitationRevocationResponseSchema)
      .mutation(async ({ ctx, input }) => {
        const result = await ctx.tribes.revokeTribeInvitation(input);

        if (result.status !== TRIBE_INVITATION_STATUS.revoked) {
          throw new TRPCError({
            code: result.status === TRIBE_INVITATION_STATUS.notFound ? "NOT_FOUND" : "FORBIDDEN",
          });
        }

        return { message: TRIBE_INVITATION_REVOCATION_COPY.revoked, status: result.status };
      }),
  }),
  messages: trpc.router({
    remove: memberMutation
      .input(deleteTribeMessageInputSchema)
      .output(tribeMessageDeletionResponseSchema)
      .mutation(async ({ ctx, input }) => {
        const result = await ctx.messages.deleteTribeMessage({
          ...input,
          userId: ctx.authenticatedMemberId,
        });
        if (result.status !== MESSAGE_MUTATION_STATUS.deleted) {
          throw new TRPCError({
            code: result.status === MESSAGE_MUTATION_STATUS.notFound ? "NOT_FOUND" : "FORBIDDEN",
            cause: new TribeMessageDeletionError(result.status),
          });
        }

        ctx.revalidateTribeRound(input.tribeSlug);
        return { messageId: input.messageId, message: TRIBE_MESSAGE_DELETION_COPY.deleted };
      }),
  }),
  notifications: trpc.router({
    inbox: memberProcedure
      .input(z.undefined())
      .output(notificationInboxSchema)
      .query(({ ctx }) => ctx.notifications.getNotificationInbox()),
    unreadCount: memberProcedure
      .input(z.undefined())
      .output(notificationUnreadCountSchema)
      .query(({ ctx }) => ctx.notifications.getUnreadNotificationCount()),
    markAllRead: memberMutation
      .input(z.undefined())
      .output(notificationMarkReadResponseSchema)
      .mutation(({ ctx }) => ctx.notifications.markAllNotificationsRead()),
    markRead: memberMutation
      .input(notificationRouteParamsSchema)
      .output(notificationMarkReadResponseSchema)
      .mutation(async ({ ctx, input }) => {
        const result = await ctx.notifications.markNotificationRead(input);
        if (result.status !== NOTIFICATION_MUTATION_STATUS.marked) {
          throw new TRPCError({ code: "NOT_FOUND" });
        }

        return { unreadCount: result.unreadCount };
      }),
  }),
  subscriptions: trpc.router({
    selectFreeEntry: memberMutation
      .input(selectFreeEntryInputSchema)
      .output(selectFreeEntryResponseSchema)
      .mutation(async ({ ctx, input }) => {
        assertFreeEntryUpdated(await ctx.subscriptions.setTribeFreeJoinAsCurrent(input));
        ctx.revalidateStoryAbout(input.tribeSlug);

        return { freeJoinIsCurrent: true as const, message: FREE_ENTRY_COPY.current };
      }),
    setOpenFreeEntry: memberMutation
      .input(setOpenFreeEntryInputSchema)
      .output(setOpenFreeEntryResponseSchema)
      .mutation(async ({ ctx, input }) => {
        assertFreeEntryUpdated(await ctx.subscriptions.setTribeOpenFreeJoin(input));
        ctx.revalidateStoryAbout(input.tribeSlug);

        return {
          openFreeJoinEnabled: input.enabled,
          message: input.enabled ? FREE_ENTRY_COPY.enabled : FREE_ENTRY_COPY.disabled,
        };
      }),
    selectCurrentPrice: memberMutation
      .input(selectCurrentSubscriptionPriceInputSchema)
      .output(currentSubscriptionPriceResponseSchema)
      .mutation(async ({ ctx, input }) => {
        const selection = confirmCurrentPriceSelection(await ctx.subscriptions.makeTribeSubscriptionPriceCurrent(input));
        if (selection.price.productKey === TRIBE_SUBSCRIPTION_PRODUCT_KEY.membership) {
          ctx.revalidateStoryAbout(input.tribeSlug);
        }
        return selection;
      }),
    updateAccountLabel: memberMutation
      .input(updateMercadoPagoAccountLabelInputSchema)
      .output(mercadoPagoAccountLabelResponseSchema)
      .mutation(async ({ ctx, input }) =>
        confirmAccountLabelUpdate(await ctx.subscriptions.updateTribePaymentIntegrationAccountLabel(input))
      ),
  }),
  welcome: trpc.router({
    selectLink: memberMutation
      .input(recordWelcomeLinkSelectionInputSchema)
      .output(welcomeLinkSelectionResponseSchema)
      .mutation(async ({ ctx, input }) => {
        const result = await ctx.tribes.recordTribeWelcomeSelection(input);
        if (result.status !== TRIBE_WELCOME_SELECTION_STATUS.recorded) {
          throw new TRPCError({
            code: result.status === TRIBE_WELCOME_SELECTION_STATUS.invalidLink ? "NOT_FOUND" : "FORBIDDEN",
            cause: new WelcomeSelectionError(result.status),
          });
        }

        return { message: WELCOME_LINK_SELECTION_COPY.recorded, welcomeLinkId: input.welcomeLinkId };
      }),
  }),
});

export type AppRouter = typeof appRouter;
