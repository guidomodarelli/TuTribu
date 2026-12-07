/** Runs the existing application suites with real React and framework adapters. */
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const TEST_FILES = "tests/**/*.test.{ts,tsx}";
const MODULE_LOGIC_TESTS = "tests/unit/modules/*/{application,domain}/**/*.test.ts";
const IGNORED_TEST_PATHS = ["**/node_modules/**", "**/.claude/**", "**/.next/**"];
const MAX_TEST_WORKERS = 4;

export default defineConfig({
  plugins: [react({ compiler: true })],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./", import.meta.url)),
      // Next's build-time marker has no runtime behavior in server integration tests.
      "server-only": "next/dist/compiled/server-only/empty.js",
    },
  },
  test: {
    globals: true,
    clearMocks: false,
    // RTL's polling must progress when a behavior test enables fake timers.
    fakeTimers: { shouldAdvanceTime: true },
    setupFiles: ["./vitest.setup.ts"],
    fsModuleCache: true,
    // Complementary globs keep the full suite discoverable by the existing shards.
    projects: [
      {
        extends: true,
        test: {
          name: "module-logic",
          environment: "node",
          include: [MODULE_LOGIC_TESTS],
          exclude: IGNORED_TEST_PATHS,
        },
      },
      {
        extends: true,
        test: {
          name: "application",
          environment: "jsdom",
          include: [TEST_FILES],
          exclude: [...IGNORED_TEST_PATHS, MODULE_LOGIC_TESTS],
        },
      },
    ],
    testTimeout: 30_000,
    maxWorkers: MAX_TEST_WORKERS,
    css: { modules: { classNameStrategy: "non-scoped" } },
    server: { deps: { inline: ["@golfo/ui", "@next/env"] } },
  },
});
