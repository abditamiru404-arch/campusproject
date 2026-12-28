/**
 * In-memory store for issued password-reset tokens.
 *
 * Each entry holds the bcrypt hash of the OTP, the number of verification
 * attempts made, whether the token has been used, and an expiry. The store
 * enforces the security rules that matter for password reset:
 *   · single-use — a token is burned on the first successful verify;
 *   · attempt cap — too many failed OTP tries invalidates the token;
 *   · expiry — tokens self-expire after OTP_TTL_MS.
 *
 * Extracted into its own module so the security logic is unit-testable without
 * a database or email service.
 *
 * NOTE: this store is per-process. For a multi-process / multi-instance
 * deployment (e.g. behind a load balancer) move this to Redis or a DB table so
 * a reset started on one instance can be verified on another. For a single
 * Node process — the common deployment for this app — it is correct and keeps
 * the OTP out of the database.
 */

export const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const MAX_OTP_ATTEMPTS = 5; // per issued token

const resetTokens = new Map();

// Periodically sweep expired tokens so the map cannot grow without bound.
const sweepInterval = setInterval(() => {
  sweep();
}, 60 * 1000);
// Do not keep the process alive solely for the sweeper.
if (typeof sweepInterval.unref === "function") sweepInterval.unref();

/** Remove every expired entry. */
export const sweep = () => {
  const now = Date.now();
  for (const [token, entry] of resetTokens) {
    if (entry.expiresAt <= now) resetTokens.delete(token);
  }
};

/**
 * Register a freshly issued reset token.
 * @param {string} token - the signed JWT that identifies this reset attempt
 * @param {string} otpHash - bcrypt hash of the OTP
 * @param {number} [now] - injection point for tests
 */
export const issueToken = (token, otpHash, now = Date.now()) => {
  sweep();
  resetTokens.set(token, {
    otpHash,
    attempts: 0,
    used: false,
    expiresAt: now + OTP_TTL_MS,
  });
};

/**
 * Look up a token and report whether it is currently usable.
 * Returns `{ state: "ok"|"unknown"|"used"|"expired" }` and the entry when ok.
 */
export const lookupToken = (token, now = Date.now()) => {
  const entry = resetTokens.get(token);
  if (!entry) return { state: "unknown" };
  if (entry.used) return { state: "used" };
  if (entry.expiresAt <= now) {
    resetTokens.delete(token);
    return { state: "expired" };
  }
  return { state: "ok", entry };
};

/**
 * Record a failed OTP attempt. Returns the updated entry, or `null` if the
 * token was invalidated by reaching the attempt cap (in which case it is
 * deleted from the store).
 */
export const recordFailedAttempt = (token) => {
  const entry = resetTokens.get(token);
  if (!entry) return null;
  entry.attempts += 1;
  if (entry.attempts >= MAX_OTP_ATTEMPTS) {
    resetTokens.delete(token);
    return null;
  }
  return entry;
};

/**
 * Consume a token after a successful OTP verify. A token can only be consumed
 * once; subsequent attempts return `{ state: "used" }`.
 */
export const consumeToken = (token) => {
  const entry = resetTokens.get(token);
  if (!entry) return { state: "unknown" };
  if (entry.used) return { state: "used" };
  entry.used = true;
  resetTokens.delete(token);
  return { state: "ok" };
};

/** Test-only helper to reset the store between cases. */
export const _resetStore = () => {
  resetTokens.clear();
};
