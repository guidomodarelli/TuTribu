/** @vitest-environment node */
/** Calibrates the real Node cipher provider, including when a different runtime runs the tests. */
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import type { nativeCipherScenarios } from "@/tests/support/messaging-native-cipher-probe.mjs";

const runNode = promisify(execFile);
const probe = fileURLToPath(new URL("../../support/messaging-native-cipher-probe.mjs", import.meta.url));

/** Runs a cipher observation against Node's native async provider. */
async function runNativeCipherScenario(scenario: keyof typeof nativeCipherScenarios): Promise<void> {
  await runNode("node", [probe, scenario]);
}

describe("native cipher observation", () => {
  it("observes real encryption and decryption while preserving the actual plaintext result", () =>
    expect(runNativeCipherScenario("encryptAndDecrypt")).resolves.toBeUndefined());

  it("keeps concurrent work outside the observation separate from a real HMAC operation", () =>
    expect(runNativeCipherScenario("isolateConcurrentWork")).resolves.toBeUndefined());

  it("preserves the actual native authentication failure rather than returning an empty success", () =>
    expect(runNativeCipherScenario("preserveAuthenticationFailure")).resolves.toBeUndefined());
});
