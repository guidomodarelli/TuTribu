/** Preserves the CSS module and fake timer defaults used by the Vitest setup. */
import { plugin } from "bun";
import { vi } from "vitest";

const setFakeClock = vi.useFakeTimers.bind(vi);
vi.useFakeTimers = (options) => setFakeClock({ shouldAdvanceTime: true, ...options });

plugin({
  name: "test-scss-modules",
  setup(build) {
    build.onLoad({ filter: /\.module\.scss$/ }, () => ({
      // Vitest's non-scoped CSS modules expose the class name without loading the stylesheet.
      contents: "export default new Proxy(Object.create(null), { get(_target, className) { return className; } });",
      loader: "js",
    }));
  },
});
