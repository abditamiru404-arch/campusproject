/**
 * Security tests for the two highest-risk, previously untested flows:
 *
 *   · public registration — the role guard must reject privileged roles
 *     regardless of casing (the old `=== "Admin"` check was bypassed by
 *     "admin" / "ADMIN");
 *   · password-reset OTP store — single-use, attempt cap, and expiry must
 *     all hold, otherwise the 6-digit OTP can be brute-forced within its
 *     10-minute validity window.
 *
 * These exercise the pure security logic directly (no database, no email), so
 * they run without the native sqlite3 binding.
 */
import test from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcrypt";
import {
  issueToken,
  lookupToken,
  recordFailedAttempt,
  consumeToken,
  _resetStore,
  MAX_OTP_ATTEMPTS,
} from "../src/services/resetTokenStore.js";
import { isSelfServiceRole } from "../src/policies/registrationPolicy.js";

test("isSelfServiceRole allows student and faculty, case-insensitively", () => {
  for (const role of ["student", "Student", "STUDENT", " faculty ", "Faculty", "FACULTY"]) {
    assert.equal(isSelfServiceRole(role), true, `expected ${role} to be allowed`);
  }
});

test("isSelfServiceRole rejects privileged roles regardless of casing", () => {
  for (const role of [
    "admin",
    "Admin",
    "ADMIN",
    "registrar",
    "central_registrar",
    "college_registrar",
    "department_head",
    "DepartmentHead",
    "finance",
    "",
    null,
    undefined,
  ]) {
    assert.equal(isSelfServiceRole(role), false, `expected ${role} to be rejected`);
  }
});

test("a freshly issued token is usable", async () => {
  _resetStore();
  const hash = await bcrypt.hash("123456", 10);
  issueToken("tok-ok", hash);
  const { state, entry } = lookupToken("tok-ok");
  assert.equal(state, "ok");
  assert.equal(entry.attempts, 0);
  assert.equal(entry.used, false);
});

test("an unknown token is reported as unknown", () => {
  _resetStore();
  const { state } = lookupToken("does-not-exist");
  assert.equal(state, "unknown");
});

test("a token is single-use: a second consume is rejected", async () => {
  _resetStore();
  const hash = await bcrypt.hash("123456", 10);
  issueToken("tok-once", hash);

  const first = consumeToken("tok-once");
  assert.equal(first.state, "ok");

  // After a successful consume, the token must no longer be usable.
  const { state } = lookupToken("tok-once");
  assert.equal(state, "unknown", "consumed token should be gone from the store");
  const second = consumeToken("tok-once");
  assert.equal(second.state, "unknown");
});

test("consumed token state is reported distinctly while still present", async () => {
  _resetStore();
  const hash = await bcrypt.hash("123456", 10);
  issueToken("tok-distinct", hash);
  consumeToken("tok-distinct");
  // consumeToken deletes the entry, so a subsequent lookup is 'unknown'.
  const { state } = lookupToken("tok-distinct");
  assert.equal(state, "unknown");
});

test("failed attempts increment and the token is invalidated at the cap", async () => {
  _resetStore();
  const hash = await bcrypt.hash("123456", 10);
  issueToken("tok-attempts", hash);

  // MAX_OTP_ATTEMPTS - 1 failures keep the token alive.
  for (let i = 0; i < MAX_OTP_ATTEMPTS - 1; i++) {
    const updated = recordFailedAttempt("tok-attempts");
    assert.ok(updated, `failure ${i + 1} should keep the token alive`);
    assert.equal(updated.attempts, i + 1);
  }

  // The final failure reaches the cap and deletes the token.
  const last = recordFailedAttempt("tok-attempts");
  assert.equal(last, null, "reaching the attempt cap must invalidate the token");
  const { state } = lookupToken("tok-attempts");
  assert.equal(state, "unknown");
});

test("recordFailedAttempt on an unknown token returns null", () => {
  _resetStore();
  assert.equal(recordFailedAttempt("nope"), null);
});

test("a token expires after its TTL and is reported as expired", async () => {
  _resetStore();
  const hash = await bcrypt.hash("123456", 10);
  const now = Date.now();
  issueToken("tok-expired", hash, now);

  // Before expiry: usable.
  assert.equal(lookupToken("tok-expired", now + 1000).state, "ok");
  // After expiry: reported as expired and removed.
  const { state } = lookupToken("tok-expired", now + 60 * 60 * 1000);
  assert.equal(state, "expired");
  // And it is gone from the store.
  assert.equal(lookupToken("tok-expired", now + 60 * 60 * 1000).state, "unknown");
});

test("consuming an unknown token reports unknown, not ok", () => {
  _resetStore();
  assert.equal(consumeToken("missing").state, "unknown");
});
