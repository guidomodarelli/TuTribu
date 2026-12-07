import { createRequire } from "node:module";
import { vi } from "vitest";
/**
 * The shared `Link` only adds behavior to Next.js' `Link`: it flips the
 * prefetch default to `false`. Next.js never reflects `prefetch` to the DOM
 * (it is handled internally through the router and an IntersectionObserver),
 * so the wrapper contract cannot be observed in jsdom without intercepting the
 * prop. We mock `next/link` to surface the forwarded `prefetch` as a data
 * attribute, so both navigation tests exercise the same adapter. The mock stays minimal
 * and only renders an anchor, so the test still exercises the real wrapper.
 */
function PrefetchFixture({
  children,
  href,
  prefetch,
  ...props
}: {
  children: React.ReactNode;
  href: string;
  prefetch?: boolean;
} & React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a href={href} data-prefetch={String(prefetch)} {...props}>{children}</a>;
}

vi.mock("next/link.js", () => ({
  __esModule: true,
  default: PrefetchFixture,
}));

if (process.versions.bun) {
  // Bun scopes vi.mock to app modules. The Next adapter that imports this link lives in node_modules.
  const { mock } = createRequire(import.meta.url)("bun:test") as {
    mock: { module: typeof vi.doMock };
  };
  mock.module("next/link.js", () => ({ default: PrefetchFixture }));
}
