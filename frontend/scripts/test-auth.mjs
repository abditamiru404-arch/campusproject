import assert from "node:assert/strict";

const values = new Map();
globalThis.localStorage = {
  getItem: (key) => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, String(value)),
  removeItem: (key) => values.delete(key),
};

const { saveUser, getUser, getToken, logout } = await import("../src/utils/auth.js");

saveUser({
  role: "Student",
  name: "Student One",
  token: "jwt-secret",
  password: "secret",
  profile: { email: "student@example.edu", accessToken: "nested-secret", otpHash: "nested-otp-secret" },
});
assert.deepEqual(JSON.parse(values.get("user")), {
  role: "Student",
  name: "Student One",
  profile: { email: "student@example.edu" },
});
assert.equal(values.has("token"), false);
assert.equal(getToken(), null);

// Simulate state written by the old implementation and verify that reading it
// removes embedded credentials and migrates the legacy key.
values.set("user", JSON.stringify({ role: "Admin", token: "old-jwt" }));
values.set("userData", JSON.stringify({ role: "Admin", accessToken: "old-access" }));
values.set("token", "old-jwt");
assert.deepEqual(getUser(), { role: "Admin" });
assert.deepEqual(JSON.parse(values.get("user")), { role: "Admin" });
assert.equal(values.has("userData"), false);
assert.equal(values.has("token"), false);

values.set("user", "not-json");
values.set("token", "stale-jwt");
assert.equal(getUser(), null);
assert.equal(values.has("user"), false);
assert.equal(values.has("token"), false);

saveUser({ role: "Student" });
logout();
assert.equal(values.has("user"), false);
assert.equal(values.has("userData"), false);
assert.equal(values.has("token"), false);

console.log("  ok   session storage excludes credentials and cleans legacy tokens");
console.log("\n1/1 auth storage checks passed");
