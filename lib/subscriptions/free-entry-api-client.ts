import { browserTrpc } from "@/lib/trpc/browser-client";
import {
  selectFreeEntryResponseSchema,
  setOpenFreeEntryResponseSchema,
} from "@/src/modules/subscriptions/application/results/free-entry-public-dto-schemas";
import { FREE_ENTRY_COPY } from "@/src/modules/subscriptions/constants/free-entry";
import { readConfirmedSubscriptionMutation } from "./confirmed-subscription-mutation";

/** Confirms the current membership entry option. */
export function selectFreeEntryRequest(tribeSlug: string) {
  return readConfirmedSubscriptionMutation(
    () => browserTrpc.subscriptions.selectFreeEntry.mutate({ tribeSlug }),
    selectFreeEntryResponseSchema,
    FREE_ENTRY_COPY.currentUnconfirmed
  );
}

/** Confirms the setting before keeping the optimistic toggle. */
export function setOpenFreeEntryRequest(tribeSlug: string, enabled: boolean) {
  return readConfirmedSubscriptionMutation(
    () => browserTrpc.subscriptions.setOpenFreeEntry.mutate({ tribeSlug, enabled }),
    setOpenFreeEntryResponseSchema.refine((result) => result.openFreeJoinEnabled === enabled),
    FREE_ENTRY_COPY.openJoinUnconfirmed
  );
}
