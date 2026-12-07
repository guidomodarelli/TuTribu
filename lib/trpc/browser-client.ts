import { createTRPCClient, httpLink, routerType } from "@trpc/client";

import type { AppRouter } from "@/app/api/trpc/router";
import { ROUTES } from "@/src/constants/routes";

const NO_STORE_CACHE: RequestCache = "no-store";

/** Builds a same-origin client for ordinary or navigation-adjacent requests. */
function createBrowserTrpcClient(keepalive?: true) {
  return createTRPCClient({
    router: routerType<AppRouter>(),
    links: [
      httpLink({
        url: ROUTES.api.trpc,
        fetch: (url, init) => fetch(url, { ...init, cache: NO_STORE_CACHE, keepalive }),
      }),
    ],
  });
}

/** Client whose procedure names, inputs and results are inferred from the server router. */
export const browserTrpc = createBrowserTrpcClient();

/** Client for writes that need to finish if a click immediately navigates away. */
export const navigationTrpc = createBrowserTrpcClient(true);
