import crypto from "node:crypto";

/**
 * Compares submitted setup authorization secret against expected secret in constant time
 * by hashing both values with SHA-256 (preventing length or byte timing leaks).
 * Refuses any expected secret shorter than 16 characters.
 *
 * @param {unknown} submitted
 * @param {unknown} expected
 * @returns {boolean}
 */
export function verifySetupSecretConstantTime(submitted, expected) {
  if (typeof expected !== "string" || expected.trim().length < 16) {
    return false;
  }
  if (typeof submitted !== "string" || submitted.trim().length === 0) {
    return false;
  }

  const submittedDigest = crypto
    .createHash("sha256")
    .update(submitted.trim(), "utf8")
    .digest();
  const expectedDigest = crypto
    .createHash("sha256")
    .update(expected.trim(), "utf8")
    .digest();

  return crypto.timingSafeEqual(submittedDigest, expectedDigest);
}
