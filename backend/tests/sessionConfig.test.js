import test from "node:test";
import assert from "node:assert/strict";
import { sessionTtlToMilliseconds } from "../src/config/session.js";

test("session TTL parses the configured day and hour units for cookie alignment", () => {
  assert.equal(sessionTtlToMilliseconds("1d"), 86_400_000);
  assert.equal(sessionTtlToMilliseconds("12h"), 43_200_000);
  assert.equal(sessionTtlToMilliseconds("30m"), 1_800_000);
  assert.equal(sessionTtlToMilliseconds("120"), 120_000);
});

test("invalid or non-positive session TTLs are rejected for the safe default", () => {
  assert.equal(sessionTtlToMilliseconds(""), null);
  assert.equal(sessionTtlToMilliseconds("0d"), null);
  assert.equal(sessionTtlToMilliseconds("forever"), null);
});
