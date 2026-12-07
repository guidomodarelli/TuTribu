import { createTRPCClient, httpLink, routerType } from "@trpc/client";

import type { AppRouter } from "@/app/api/trpc/router";
import { ROUTES } from "@/src/constants/routes";

const NO_STORE_CACHE: RequestCache = "no-store";

/** Same-origin client. Procedure names, inputs and results are inferred from the server router. */
export const browserTrpc = createTRPCClient({
  router: routerType<AppRouter>(),
  links: [
    httpLink({
      url: ROUTES.api.trpc,
      fetch: (url, init) => fetch(url, { ...init, cache: NO_STORE_CACHE }),
    }),
  ],
});
