/**
 * Error-handling tests for the shared API client layer.
 *
 * The frontend has no browser test runner; this follows the existing convention
 * (`test-cost-sharing.mjs`, `smoke-render.mjs`) and uses `node:test`-free plain
 * assertions on the real modules, plus one server-rendered check that the
 * sentence actually reaches the screen.
 *
 * Covered: network failure, timeout, cancellation, 400 validation, 401, 403,
 * 404, 409 duplicate, 422 term lock, 429, 5xx with a technical message, legacy
 * `details[]` payloads, HTML error pages and safe-message filtering.
 *
 * Usage: npm run test:api-errors
 */
import assert from "node:assert/strict";
import { build } from "esbuild";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const {
  getApiErrorMessage,
  getApiErrorDetails,
  getFieldErrors,
  isUserFacingMessage,
  isCanceledRequest,
} = await import("../src/utils/apiError.js");

const results = [];
const test = async (name, fn) => {
  try {
    await fn();
    results.push({ name, ok: true });
  } catch (error) {
    results.push({ name, ok: false, error });
  }
};

/** Minimal axios-error shape. */
const apiError = ({ status, data, code, headers = {} } = {}) => {
  const error = new Error(`Request failed with status code ${status ?? "network"}`);
  if (status === undefined) {
    error.code = code || "ERR_NETWORK";
    return error;
  }
  error.response = { status, data, headers };
  return error;
};

/* ------------------------------- transport -------------------------------- */

await test("network failure explains the connection problem", () => {
  const error = apiError({ code: "ERR_NETWORK" });
  assert.equal(getApiErrorMessage(error), "Cannot reach the server. Check your connection and try again.");
  assert.equal(getApiErrorDetails(error).isRetryable, true);
});

await test("offline users are told they are offline", () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", { value: { onLine: false }, configurable: true });
  const message = getApiErrorMessage(apiError({ code: "ERR_NETWORK" }));
  if (descriptor) Object.defineProperty(globalThis, "navigator", descriptor);
  else delete globalThis.navigator;
  assert.match(message, /offline/i);
});

await test("timeouts are reported as timeouts, not as a server bug", () => {
  const error = apiError({ code: "ECONNABORTED" });
  const details = getApiErrorDetails(error);
  assert.match(details.message, /took too long/i);
  assert.equal(details.code, "TIMEOUT");
  assert.equal(details.isRetryable, true);
});

await test("a cancelled request maps to an empty message, flagged as cancelled", () => {
  const error = new Error("canceled");
  error.code = "ERR_CANCELED";
  assert.equal(isCanceledRequest(error), true);
  const details = getApiErrorDetails(error);
  assert.equal(details.isCanceled, true);
  assert.equal(details.message, "");
});

/* -------------------------------- statuses -------------------------------- */

await test("401 asks the user to sign in again", () => {
  const details = getApiErrorDetails(apiError({ status: 401, data: {} }));
  assert.equal(details.isSessionError, true);
  assert.match(details.message, /session has expired/i);
});

await test("401 keeps the backend sentence when it is user-facing", () => {
  const message = getApiErrorMessage(
    apiError({ status: 401, data: { code: "NOT_SIGNED_IN", message: "You are not signed in. Please sign in to continue." } }),
  );
  assert.equal(message, "You are not signed in. Please sign in to continue.");
});

await test("403 explains missing permission and is not treated as a session error", () => {
  const details = getApiErrorDetails(apiError({ status: 403, data: { code: "FORBIDDEN" } }));
  assert.equal(details.isPermissionError, true);
  assert.equal(details.isSessionError, false);
  assert.match(details.message, /do not have permission/i);
});

await test("404 says the record may have been removed", () => {
  assert.match(getApiErrorMessage(apiError({ status: 404, data: {} })), /could not be found/i);
});

await test("409 duplicate record reads as a duplicate, not a crash", () => {
  const message = getApiErrorMessage(
    apiError({ status: 409, data: { code: "DUPLICATE_RECORD" } }),
  );
  assert.match(message, /already exists/i);
});

await test("422 term lock keeps the registrar action explainable", () => {
  const message = getApiErrorMessage(
    apiError({ status: 422, data: { code: "TERM_READ_ONLY", message: "Semester is read-only" } }),
  );
  assert.equal(message, "Semester is read-only");
});

await test("429 asks the user to wait", () => {
  assert.match(getApiErrorMessage(apiError({ status: 429, data: {} })), /too many requests/i);
  assert.equal(getApiErrorDetails(apiError({ status: 429, data: {} })).isRetryable, true);
});

/* --------------------------------- 5xx ------------------------------------ */

await test("5xx never shows a database or stack message", () => {
  const error = apiError({
    status: 500,
    data: {
      success: false,
      message: "ER_BAD_FIELD_ERROR: Unknown column 'phone' in field list",
      stack: "at handler (/home/user/campusproject/backend/src/controllers/x.js:10:2)",
    },
    headers: { "x-request-id": "req-abc-123456" },
  });
  const message = getApiErrorMessage(error);
  assert.doesNotMatch(message, /ER_[A-Z_]+|home\/user|\.js:/);
  assert.match(message, /could not complete the request/i);
  assert.match(message, /Reference: req-abc-123456/);
});

await test("5xx with a recognised code uses the specific sentence", () => {
  const message = getApiErrorMessage(
    apiError({ status: 503, data: { success: false, code: "SERVICE_UNAVAILABLE" } }),
  );
  assert.match(message, /temporarily unavailable/i);
});

await test("HTML error pages (dev proxy / gateway) do not leak markup", () => {
  const error = apiError({ status: 502, data: "<!doctype html><html><body>Bad gateway</body></html>" });
  const message = getApiErrorMessage(error);
  assert.doesNotMatch(message, /html|gateway/i);
  assert.match(message, /updated|again/i);
});

/* ------------------------------ validation -------------------------------- */

await test("validation errors surface the first field message", () => {
  const error = apiError({
    status: 400,
    data: {
      success: false,
      code: "VALIDATION_ERROR",
      message: "Please review the highlighted fields and correct the information.",
      errors: [
        { field: "academic_year", message: "Academic year is required." },
        { field: "tuition_cost", message: "Must be a non-negative amount." },
      ],
    },
  });
  // The backend headline is generic but correct; the field list is the detail.
  assert.match(getApiErrorMessage(error), /review the highlighted fields/i);
  assert.deepEqual(getFieldErrors(error), {
    academic_year: "Academic year is required.",
    tuition_cost: "Must be a non-negative amount.",
  });
  assert.equal(getApiErrorDetails(error).isValidationError, true);
});

await test("legacy details[] payloads are still understood", () => {
  const error = apiError({
    status: 400,
    data: { details: [{ field: "semester", message: "Semester must be I or II." }] },
  });
  assert.deepEqual(getFieldErrors(error), { semester: "Semester must be I or II." });
});

await test("technical field messages are dropped instead of rendered", () => {
  const error = apiError({
    status: 400,
    data: {
      errors: [
        { field: "x", message: "ER_BAD_FIELD_ERROR: Unknown column 'tuition'" },
        { field: "y", message: "Tuition is required." },
      ],
    },
  });
  assert.deepEqual(getFieldErrors(error), { y: "Tuition is required." });
});

/* -------------------------------- helpers --------------------------------- */

await test("isUserFacingMessage accepts sentences and rejects internal text", () => {
  assert.equal(isUserFacingMessage("Student not found"), true);
  assert.equal(isUserFacingMessage("SequelizeForeignKeyConstraintError"), false);
  assert.equal(isUserFacingMessage('{"success":false}'), false);
  assert.equal(isUserFacingMessage("   "), false);
  assert.equal(isUserFacingMessage("x".repeat(400)), false);
  assert.equal(isUserFacingMessage(undefined), false);
});

await test("unknown shapes fall back to the caller's sentence", () => {
  assert.equal(getApiErrorMessage(undefined, "Could not save the agreement."), "Could not save the agreement.");
  assert.equal(
    getApiErrorMessage(apiError({ status: 400, data: {} }), "Could not save the agreement."),
    "Some of the information sent was not accepted. Check the form and try again.",
  );
});

await test("cost-sharing hold codes still produce a sensible sentence", () => {
  const message = getApiErrorMessage(
    apiError({ status: 409, data: { success: false, code: "COST_SHARING_HOLD", message: "Cost-sharing clearance is on hold" } }),
  );
  assert.equal(message, "Cost-sharing clearance is on hold");
});

/* ------------------------------ rendered check ----------------------------- */

await test("an error state renders the mapped sentence to the user", async () => {
  // Build inside node_modules/.cache so the bundle resolves `react` normally.
  const cacheDir = join(root, "node_modules", ".cache");
  mkdirSync(cacheDir, { recursive: true });
  const dir = mkdtempSync(join(cacheDir, "api-error-render-"));
  try {
    const outfile = join(dir, "bundle.mjs");
    await build({
      entryPoints: [join(root, "src/ui/common/States.jsx")],
      outfile,
      bundle: true,
      format: "esm",
      platform: "node",
      jsx: "automatic",
      absWorkingDir: root,
      nodePaths: [join(root, "node_modules")],
      external: ["react", "react-dom", "react-dom/server", "lucide-react"],
      logLevel: "silent",
    });
    const { ErrorState } = await import(`file://${outfile}`);
    const html = renderToStaticMarkup(
      React.createElement(ErrorState, {
        message: getApiErrorMessage(apiError({ status: 500, data: { message: "SequelizeDatabaseError" } })),
        onRetry: () => {},
      }),
    );
    assert.match(html, /could not complete the request/i);
    assert.doesNotMatch(html, /Sequelize/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/* --------------------------------- output --------------------------------- */

let failed = 0;
for (const result of results) {
  if (result.ok) {
    console.log(`  ok  ${result.name}`);
  } else {
    failed += 1;
    console.error(`  FAIL ${result.name}`);
    console.error(`       ${result.error?.message?.split("\n").slice(0, 6).join("\n       ")}`);
  }
}
console.log(`\n${results.length - failed}/${results.length} api-error tests passed`);
if (failed) process.exit(1);
