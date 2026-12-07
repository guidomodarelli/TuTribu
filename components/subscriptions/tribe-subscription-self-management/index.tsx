"use client";

/**
 * Renders member subscription self-management controls.
 *
 * @module tribe-subscription-self-management
 */

import { useRef, useState } from "react";
import { LoaderCircleIcon, XCircleIcon } from "lucide-react";
import { toast, Button, PresenceSwap } from "@golfo/ui";

import {
  memberSubscriptionCancellationResponseSchema,
  subscriptionCancellationMessageSchema,
} from "@/src/modules/subscriptions/application/results/member-subscription-cancellation-public-dto-schema";
import { TRIBE_MEMBER_SUBSCRIPTION_STATUS } from "@/src/modules/subscriptions/constants/subscriptions";
import styles from "./styles.module.scss";

const SUBSCRIPTION_SELF_MANAGEMENT_COPY = {
  cancelButton: "Cancelar suscripción",
  canceledDescription:
    "Esta suscripción ya no genera cobros futuros.",
  canceledTitle: "Suscripción cancelada",
  confirmButton: "Confirmar cancelación",
  confirmMessage:
    "Confirmá la cancelación para detener el cobro recurrente en Mercado Pago.",
  description:
    "Podés cancelar tu suscripción mensual. Si tu acceso a la tribu depende de esa suscripción, se desactiva al cancelar.",
  errorFallback: "No pudimos cancelar la suscripción. Intentá de nuevo.",
  eyebrow: "Suscripción",
  keepButton: "Mantener suscripción",
  statusLabel: "Estado",
  title: "Gestionar suscripción",
  unconfirmed: "No pudimos confirmar la cancelación. Actualizá la pantalla para comprobar el estado.",
} as const;

const SUBSCRIPTION_STATUS_COPY = {
  [TRIBE_MEMBER_SUBSCRIPTION_STATUS.active]: "activa",
  [TRIBE_MEMBER_SUBSCRIPTION_STATUS.canceled]: "cancelada",
  [TRIBE_MEMBER_SUBSCRIPTION_STATUS.paused]: "pausada",
  [TRIBE_MEMBER_SUBSCRIPTION_STATUS.pending]: "pendiente",
  [TRIBE_MEMBER_SUBSCRIPTION_STATUS.removedBySubscription]: "removida",
} as const;

const SUBSCRIPTION_SELF_MANAGEMENT_REQUEST = {
  apiTribes: "/api/tribes/",
  buttonType: "button",
  currentSubscriptionSegment: "/subscriptions/current",
  deleteMethod: "DELETE",
  dangerVariant: "danger",
  ghostVariant: "ghost",
  statusRole: "status",
} as const;

type TribeSubscriptionSelfManagementProps = {
  subscriptionStatus: keyof typeof SUBSCRIPTION_STATUS_COPY;
  tribeSlug: string;
};

/**
 * Builds the same-origin endpoint of the member's current subscription.
 *
 * @param tribeSlug - Tribe slug.
 * @returns Relative endpoint path.
 */
function buildCurrentSubscriptionEndpoint(tribeSlug: string): string {
  return (
    SUBSCRIPTION_SELF_MANAGEMENT_REQUEST.apiTribes +
    tribeSlug +
    SUBSCRIPTION_SELF_MANAGEMENT_REQUEST.currentSubscriptionSegment
  );
}

/**
 * Owns the two-step cancellation: the first press asks for confirmation, the
 * second cancels once at a time and reports the outcome.
 *
 * @param tribeSlug - Tribe slug.
 * @returns Cancellation state and its handlers.
 */
function useSubscriptionCancellation(tribeSlug: string) {
  const [isCanceling, setIsCanceling] = useState(false);
  const [isConfirmingCancellation, setIsConfirmingCancellation] =
    useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [hasCanceled, setHasCanceled] = useState(false);
  // Guards against a second confirmation landing before the disabled state renders.
  const isCancelingRef = useRef(false);

  const handleKeepSubscription = () => {
    setIsConfirmingCancellation(false);
    setStatusMessage(null);
  };

  const handleCancelSubscription = async () => {
    if (!isConfirmingCancellation) {
      setIsConfirmingCancellation(true);
      setStatusMessage(SUBSCRIPTION_SELF_MANAGEMENT_COPY.confirmMessage);

      return;
    }

    if (isCancelingRef.current) {
      return;
    }

    isCancelingRef.current = true;
    setIsCanceling(true);
    setStatusMessage(SUBSCRIPTION_SELF_MANAGEMENT_COPY.confirmMessage);

    const reportCancellationFailure = (message: string) => {
      setStatusMessage(message);
      toast.error(message);
    };

    try {
      const response = await fetch(buildCurrentSubscriptionEndpoint(tribeSlug), {
        method: SUBSCRIPTION_SELF_MANAGEMENT_REQUEST.deleteMethod,
      });
      const body: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        const failure = subscriptionCancellationMessageSchema.safeParse(body);
        reportCancellationFailure(
          failure.success ? failure.data.message : SUBSCRIPTION_SELF_MANAGEMENT_COPY.errorFallback
        );
        return;
      }

      const cancellation = memberSubscriptionCancellationResponseSchema.safeParse(body);
      if (!cancellation.success) {
        reportCancellationFailure(SUBSCRIPTION_SELF_MANAGEMENT_COPY.unconfirmed);
        return;
      }

      setHasCanceled(true);
      setIsConfirmingCancellation(false);
      setStatusMessage(cancellation.data.message);
      toast.success(cancellation.data.message);
    } catch {
      reportCancellationFailure(SUBSCRIPTION_SELF_MANAGEMENT_COPY.unconfirmed);
    } finally {
      isCancelingRef.current = false;
      setIsCanceling(false);
    }
  };

  return {
    handleCancelSubscription,
    handleKeepSubscription,
    hasCanceled,
    isCanceling,
    isConfirmingCancellation,
    statusMessage,
  };
}

type SubscriptionCancellationActionsProps = {
  isCanceling: boolean;
  isConfirmingCancellation: boolean;
  onCancel: () => void;
  onKeep: () => void;
};

/**
 * Cancel (or confirm) button and, while confirming, the keep button.
 *
 * @param props - Cancellation state and handlers.
 * @returns The cancellation actions.
 */
function SubscriptionCancellationActions({
  isCanceling,
  isConfirmingCancellation,
  onCancel,
  onKeep,
}: SubscriptionCancellationActionsProps) {
  return (
    <div className={styles.TribeSubscriptionSelfManagement__actions}>
      <Button
        aria-busy={isCanceling || undefined}
        disabled={isCanceling}
        onClick={onCancel}
        type={SUBSCRIPTION_SELF_MANAGEMENT_REQUEST.buttonType}
        variant={SUBSCRIPTION_SELF_MANAGEMENT_REQUEST.dangerVariant}
      >
        {isCanceling ? (
          <LoaderCircleIcon
            aria-hidden
            className={styles.TribeSubscriptionSelfManagement__spinner}
          />
        ) : (
          <XCircleIcon aria-hidden />
        )}
        {isConfirmingCancellation
          ? SUBSCRIPTION_SELF_MANAGEMENT_COPY.confirmButton
          : SUBSCRIPTION_SELF_MANAGEMENT_COPY.cancelButton}
      </Button>
      {isConfirmingCancellation ? (
        <Button
          disabled={isCanceling}
          onClick={onKeep}
          type={SUBSCRIPTION_SELF_MANAGEMENT_REQUEST.buttonType}
          variant={SUBSCRIPTION_SELF_MANAGEMENT_REQUEST.ghostVariant}
        >
          {SUBSCRIPTION_SELF_MANAGEMENT_COPY.keepButton}
        </Button>
      ) : null}
    </div>
  );
}

/**
 * Lets a member cancel their own subscription through a two-step
 * confirmation, and reflects the resulting status in place.
 *
 * @param props - Current subscription status and tribe slug.
 * @returns Subscription self-management section.
 */
export function TribeSubscriptionSelfManagement({
  subscriptionStatus,
  tribeSlug,
}: TribeSubscriptionSelfManagementProps) {
  const {
    handleCancelSubscription,
    handleKeepSubscription,
    hasCanceled,
    isCanceling,
    isConfirmingCancellation,
    statusMessage,
  } = useSubscriptionCancellation(tribeSlug);
  const displayedStatus = hasCanceled
    ? TRIBE_MEMBER_SUBSCRIPTION_STATUS.canceled
    : subscriptionStatus;

  return (
    <section className={styles.TribeSubscriptionSelfManagement}>
      <p className={styles.TribeSubscriptionSelfManagement__eyebrow}>
        {SUBSCRIPTION_SELF_MANAGEMENT_COPY.eyebrow}
      </p>
      <PresenceSwap presenceKey={hasCanceled ? "canceled" : "manage"}>
        <h1 className={styles.TribeSubscriptionSelfManagement__title}>
          {hasCanceled
            ? SUBSCRIPTION_SELF_MANAGEMENT_COPY.canceledTitle
            : SUBSCRIPTION_SELF_MANAGEMENT_COPY.title}
        </h1>
        <p className={styles.TribeSubscriptionSelfManagement__description}>
          {hasCanceled
            ? SUBSCRIPTION_SELF_MANAGEMENT_COPY.canceledDescription
            : SUBSCRIPTION_SELF_MANAGEMENT_COPY.description}
        </p>
      </PresenceSwap>
      <PresenceSwap presenceKey={displayedStatus}>
        <p className={styles.TribeSubscriptionSelfManagement__status}>
          {SUBSCRIPTION_SELF_MANAGEMENT_COPY.statusLabel}:{" "}
          {SUBSCRIPTION_STATUS_COPY[displayedStatus]}
        </p>
      </PresenceSwap>
      {/* Kept mounted so assistive technology announces each message change. */}
      <div
        className={styles.TribeSubscriptionSelfManagement__feedbackRegion}
        role={SUBSCRIPTION_SELF_MANAGEMENT_REQUEST.statusRole}
      >
        {statusMessage ? (
          <PresenceSwap presenceKey={statusMessage}>
            <p className={styles.TribeSubscriptionSelfManagement__feedback}>
              {statusMessage}
            </p>
          </PresenceSwap>
        ) : null}
      </div>
      {hasCanceled ? null : (
        <SubscriptionCancellationActions
          isCanceling={isCanceling}
          isConfirmingCancellation={isConfirmingCancellation}
          onCancel={() => {
            void handleCancelSubscription();
          }}
          onKeep={handleKeepSubscription}
        />
      )}
    </section>
  );
}
