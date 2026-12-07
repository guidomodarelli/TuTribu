import { useRef, useState } from "react";
import { toast } from "@golfo/ui";

import { recordWelcomeLinkSelectionRequest } from "@/lib/tribes/welcome-link-selection-api-client";
import { MutationConfirmationError } from "@/lib/trpc/confirmed-mutation";
import type { TribeWelcomeLinkResult } from "@/src/modules/tribes/application/results/tribe-welcome-result";
import { WELCOME_LINK_SELECTION_COPY } from "@/src/modules/tribes/constants/welcome-link-selection";

const SELECTION_WINDOW_OPEN = {
  blankUrl: "about:blank",
  target: "_blank",
} as const;

/** One member choice of a welcome resource. */
export type TribeWelcomeLinkSelection = {
  /** Destination opened once the choice is recorded. */
  href: string;
  link: TribeWelcomeLinkResult;
  /** Runs once the selection is recorded and the destination opened. */
  onSelected?: () => void;
  tribeSlug: string;
};

function openDestinationWindow(): Window | null {
  const openedWindow = window.open(
    SELECTION_WINDOW_OPEN.blankUrl,
    SELECTION_WINDOW_OPEN.target
  );

  if (openedWindow) {
    openedWindow.opener = null;
  }

  return openedWindow;
}

/**
 * Records the member's welcome resource choice, one at a time, and opens its
 * destination in a window opened beforehand, so popup blockers let it through
 * (or in the current one when popups are blocked).
 * @returns The id of the link being recorded and the selection handler.
 */
export function useTribeWelcomeLinkSelection() {
  const [pendingLinkId, setPendingLinkId] = useState<string | null>(null);
  const pendingSelectionRef = useRef(false);

  const selectLink = async ({
    href,
    link,
    onSelected,
    tribeSlug,
  }: TribeWelcomeLinkSelection): Promise<void> => {
    if (pendingSelectionRef.current) {
      return;
    }

    const destinationWindow = openDestinationWindow();

    pendingSelectionRef.current = true;
    setPendingLinkId(link.id);

    try {
      await recordWelcomeLinkSelectionRequest({ tribeSlug, welcomeLinkId: link.id });

      if (destinationWindow) {
        destinationWindow.location.href = href;
      } else {
        window.location.assign(href);
      }

      onSelected?.();
    } catch (error) {
      destinationWindow?.close();
      toast.error(error instanceof MutationConfirmationError ? error.message : WELCOME_LINK_SELECTION_COPY.unexpected);
    } finally {
      pendingSelectionRef.current = false;
      setPendingLinkId(null);
    }
  };

  return { pendingLinkId, selectLink };
}
