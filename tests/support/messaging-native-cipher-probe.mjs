/** Exercises the instrumented cipher on the actual Node host, independently of the test runner. */
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { MESSAGING_CRYPTO } from "../../src/modules/messaging/constants/messaging-cryptography.ts";
import { observeMessagingNativeCipher } from "./observe-messaging-native-cipher.ts";

/** Imports real, nonextractable AES material and erases the raw bytes immediately. */
async function cipherKey() {
  const material = randomBytes(MESSAGING_CRYPTO.keyBytes);
  try {
    return await crypto.subtle.importKey("raw", material, MESSAGING_CRYPTO.aesAlgorithm, false, ["encrypt", "decrypt"]);
  } finally {
    material.fill(0);
  }
}

export const nativeCipherScenarios = {
  async encryptAndDecrypt() {
    const key = await cipherKey();
    const iv = randomBytes(MESSAGING_CRYPTO.ivBytes);
    const plaintext = new TextEncoder().encode("synthetic cipher observation");
    const encrypted = await observeMessagingNativeCipher(() => crypto.subtle.encrypt({ name: MESSAGING_CRYPTO.aesAlgorithm, iv }, key, plaintext));
    const decrypted = await observeMessagingNativeCipher(() => crypto.subtle.decrypt({ name: MESSAGING_CRYPTO.aesAlgorithm, iv }, key, encrypted.value));

    assert.equal(encrypted.cipherOperations, 1);
    assert.equal(decrypted.cipherOperations, 1);
    assert.deepEqual(new Uint8Array(decrypted.value), plaintext);
  },

  async isolateConcurrentWork() {
    const key = await cipherKey();
    const iv = randomBytes(MESSAGING_CRYPTO.ivBytes);
    const input = new TextEncoder().encode("synthetic concurrent work");
    const material = randomBytes(MESSAGING_CRYPTO.keyBytes);
    const macKey = await crypto.subtle.importKey("raw", material, { name: MESSAGING_CRYPTO.macAlgorithm, hash: MESSAGING_CRYPTO.macHash }, false, ["sign", "verify"]);
    material.fill(0);

    const [observed] = await Promise.all([
      observeMessagingNativeCipher(() => crypto.subtle.sign(MESSAGING_CRYPTO.macAlgorithm, macKey, input)),
      crypto.subtle.encrypt({ name: MESSAGING_CRYPTO.aesAlgorithm, iv }, key, input),
    ]);

    assert.equal(observed.cipherOperations, 0);
    assert.equal(await crypto.subtle.verify(MESSAGING_CRYPTO.macAlgorithm, macKey, observed.value, input), true);
  },

  async preserveAuthenticationFailure() {
    const key = await cipherKey();
    const iv = randomBytes(MESSAGING_CRYPTO.ivBytes);
    const otherIv = randomBytes(MESSAGING_CRYPTO.ivBytes);
    const ciphertext = await crypto.subtle.encrypt({ name: MESSAGING_CRYPTO.aesAlgorithm, iv }, key, new TextEncoder().encode("synthetic authenticated bytes"));
    const decrypt = () => crypto.subtle.decrypt({ name: MESSAGING_CRYPTO.aesAlgorithm, iv: otherIv }, key, ciphertext);
    let nativeError;
    try {
      await decrypt();
    } catch (error) {
      nativeError = error;
    }

    assert(nativeError instanceof DOMException);
    await assert.rejects(observeMessagingNativeCipher(async () => { throw nativeError; }), (error) => error === nativeError);
    await assert.rejects(observeMessagingNativeCipher(decrypt), { name: "OperationError" });
  },
};

if (import.meta.main) {
  const scenario = nativeCipherScenarios[process.argv[2]];
  assert.equal(typeof scenario, "function", "Missing native cipher probe scenario");
  await scenario();
}
