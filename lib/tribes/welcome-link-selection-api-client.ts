import { browserTrpc } from "@/lib/trpc/browser-client";
import { readConfirmedMutation } from "@/lib/trpc/confirmed-mutation";
import { welcomeLinkSelectionResponseSchema } from "@/src/modules/tribes/application/results/welcome-link-selection-public-dto-schema";
import { WELCOME_LINK_SELECTION_COPY } from "@/src/modules/tribes/constants/welcome-link-selection";

/** Records the Welcome resource and confirms that the response identifies it. */
export function recordWelcomeLinkSelectionRequest(
  input: Parameters<typeof browserTrpc.welcome.selectLink.mutate>[0]
) {
  return readConfirmedMutation(
    () => browserTrpc.welcome.selectLink.mutate(input),
    welcomeLinkSelectionResponseSchema.refine(
      ({ welcomeLinkId }) => welcomeLinkId.toLowerCase() === input.welcomeLinkId.toLowerCase()
    ),
    WELCOME_LINK_SELECTION_COPY.unconfirmed
  );
}
