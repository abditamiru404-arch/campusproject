/**
 * Centralised error-response contract.
 *
 * These tests pin the behaviour that the frontend relies on:
 *   · 5xx bodies never contain database text, stack traces or file paths;
 *   · 4xx bodies keep their user-facing message, but technical text is mapped;
 *   · every body carries `requestId`, and validation errors expose `errors[]`.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import {
  sanitizeBody,
  classifyTechnicalMessage,
  errorHandler,
  notFoundHandler,
  errorResponseSanitizer,
  SAFE_INTERNAL_MESSAGE,
  SAFE_DUPLICATE,
  SAFE_RELATED_RECORD,
  SAFE_DATABASE_UNAVAILABLE,
} from "../src/middleware/errorResponses.js";
import { requestContext, looksTechnical, redact } from "../src/middleware/requestContext.js";
import { validateBody, humanizeField, humanizeValidationMessage } from "../src/middleware/validate.js";

const mockRes = (statusCode = 200) => {
  const res = {
    statusCode,
    locals: {},
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    setHeader() {},
  };
  return res;
};

const mockReq = (overrides = {}) => ({
  method: "POST",
  originalUrl: "/api/cost-sharing/agreements",
  headers: {},
  cookies: {},
  requestId: "req-test-123456",
  ...overrides,
});

/* ------------------------------------------------------------------ request id */

test("requestContext reuses a valid inbound id and generates one otherwise", () => {
  const res = mockRes();
  let header = null;
  res.setHeader = (name, value) => {
    if (name === "X-Request-Id") header = value;
  };

  const req1 = { headers: { "x-request-id": "client-supplied-abc123" } };
  requestContext(req1, res, () => {});
  assert.equal(req1.requestId, "client-supplied-abc123");
  assert.equal(header, "client-supplied-abc123");

  const req2 = { headers: { "x-request-id": "not valid!" } };
  requestContext(req2, res, () => {});
  assert.match(req2.requestId, /^[0-9a-f-]{36}$/);
});

test("redact hides credentials and truncates long text", () => {
  assert.equal(redact("password=hunter2 token=abc"), "password=[redacted] token=[redacted]");
  assert.equal(redact("x".repeat(400)).endsWith("…"), true);
  assert.equal(redact(null), null);
});

/* ------------------------------------------------------------ technical detection */

test("looksTechnical flags driver, SQL, stack and path noise", () => {
  [
    "ER_BAD_FIELD_ERROR: Unknown column 'phone' in field list",
    "ER_DUP_ENTRY: Duplicate entry 'CS-2025' for key 'PRIMARY'",
    "SequelizeForeignKeyConstraintError: ...",
    "    at Object.<anonymous> (/home/user/campusproject/backend/app.js:1:1)",
    "Unknown column 'total' in 'field list'",
    "connect ECONNREFUSED 127.0.0.1:3306",
  ].forEach((text) => assert.equal(looksTechnical(text), true, text));

  ["Student not found", "Agreement is already approved", "Please select a semester"].forEach((text) =>
    assert.equal(looksTechnical(text), false, text),
  );
});

test("classifyTechnicalMessage maps duplicate, foreign key and connection errors", () => {
  assert.deepEqual(classifyTechnicalMessage("ER_DUP_ENTRY: Duplicate entry '1'"), {
    message: SAFE_DUPLICATE,
    code: "DUPLICATE_RECORD",
    status: 409,
  });
  assert.equal(
    classifyTechnicalMessage("ER_NO_REFERENCED_ROW: FOREIGN KEY constraint failed").code,
    "RELATED_RECORD",
  );
  assert.equal(
    classifyTechnicalMessage("connect ECONNREFUSED 127.0.0.1:3306").message,
    SAFE_DATABASE_UNAVAILABLE,
  );
  assert.equal(classifyTechnicalMessage("Student not found"), null);
});

/* ------------------------------------------------------------------ sanitiser */

test("sanitizeBody replaces a raw 500 message and keeps a correlation id", () => {
  const req = mockReq();
  const res = mockRes(500);
  const body = sanitizeBody(req, res, {
    success: false,
    message: "ER_BAD_FIELD_ERROR: Unknown column 'phone' in field list",
    stack: "at handler (/home/user/campusproject/backend/src/controllers/x.js:10:2)",
  });

  assert.equal(body.success, false);
  assert.equal(body.message, SAFE_INTERNAL_MESSAGE);
  assert.equal(body.code, "INTERNAL_ERROR");
  assert.equal(body.requestId, "req-test-123456");
  assert.equal(body.stack, undefined);
  assert.doesNotMatch(JSON.stringify(body), /ER_[A-Z_]+|home\/user|\.js:\d+/);
});

test("sanitizeBody keeps a domain 4xx message untouched", () => {
  const body = sanitizeBody(mockReq(), mockRes(400), {
    success: false,
    message: "Semester must be I or II.",
  });
  assert.equal(body.message, "Semester must be I or II.");
  assert.equal(body.success, false);
  assert.equal(body.requestId, "req-test-123456");
});

test("sanitizeBody maps a technical 4xx message instead of echoing it", () => {
  const body = sanitizeBody(mockReq(), mockRes(400), {
    success: false,
    message: "ER_DUP_ENTRY: Duplicate entry 'STU-1' for key 'student_id'",
  });
  assert.equal(body.message, SAFE_DUPLICATE);
  assert.equal(body.code, "DUPLICATE_RECORD");
  assert.doesNotMatch(JSON.stringify(body), /ER_DUP_ENTRY/);
});

test("sanitizeBody also sanitizes legacy error fields", () => {
  const duplicate = sanitizeBody(mockReq(), mockRes(400), {
    error: "ER_DUP_ENTRY: Duplicate entry 'STU-1' for key 'student_id'",
  });
  assert.equal(duplicate.message, SAFE_DUPLICATE);
  assert.equal(duplicate.code, "DUPLICATE_RECORD");
  assert.equal(duplicate.error, undefined);
  assert.doesNotMatch(JSON.stringify(duplicate), /ER_DUP_ENTRY|STU-1/);

  const forbidden = sanitizeBody(mockReq(), mockRes(403), { error: "Access denied" });
  assert.equal(forbidden.message, "You do not have permission to perform this action.");
  assert.equal(forbidden.error, undefined);
});

test("sanitizeBody strips technical entries from errors and details", () => {
  const body = sanitizeBody(mockReq(), mockRes(400), {
    success: false,
    message: "Please review the highlighted fields and correct the information.",
    errors: [
      { field: "tuition_cost", message: "Must be a non-negative amount" },
      { field: "x", message: "ER_BAD_FIELD_ERROR: Unknown column 'tuition'" },
    ],
    details: [{ field: "y", message: "SequelizeValidationError: bad" }],
  });
  assert.deepEqual(body.errors, [{ field: "tuition_cost", message: "Must be a non-negative amount" }]);
  assert.equal(body.details, undefined);
});

test("sanitizeBody widens terse 401/403 answers", () => {
  const forbidden = sanitizeBody(mockReq(), mockRes(403), { message: "Access denied" });
  assert.equal(forbidden.message, "You do not have permission to perform this action.");
  assert.equal(forbidden.code, "FORBIDDEN");
  assert.equal(forbidden.success, false);

  const unauthorized = sanitizeBody(mockReq(), mockRes(401), { message: "Unauthorized" });
  assert.equal(unauthorized.message, "You are not signed in. Please sign in to continue.");
});

test("sanitizeBody leaves non-object bodies and arrays alone", () => {
  assert.deepEqual(sanitizeBody(mockReq(), mockRes(200), [1, 2, 3]), [1, 2, 3]);
  assert.equal(sanitizeBody(mockReq(), mockRes(200), "text"), "text");
});

test("errorResponseSanitizer wraps res.json for any handler old or new", () => {
  const req = mockReq();
  const res = mockRes();
  let received;
  const originalJson = (payload) => {
    received = payload;
    return res;
  };
  res.json = originalJson;

  errorResponseSanitizer(req, res, () => {});
  const wrapped = res.json;

  // legacy controller style
  res.status(500);
  wrapped({ success: false, message: "SequelizeDatabaseError: no such table: student" });

  assert.equal(received.success, false);
  assert.equal(received.message, SAFE_INTERNAL_MESSAGE);
  assert.equal(received.requestId, "req-test-123456");
});

/* --------------------------------------------------------------- error handler */

test("errorHandler maps Sequelize errors to safe, specific responses", () => {
  const cases = [
    [{ name: "SequelizeUniqueConstraintError", message: "Validation error" }, 409, "DUPLICATE_RECORD", SAFE_DUPLICATE],
    [{ name: "SequelizeForeignKeyConstraintError", message: "FK failed" }, 409, "RELATED_RECORD", SAFE_RELATED_RECORD],
    [{ name: "SequelizeConnectionRefusedError", message: "connect ECONNREFUSED" }, 503, "SERVICE_UNAVAILABLE", SAFE_DATABASE_UNAVAILABLE],
  ];

  cases.forEach(([err, status, code, message]) => {
    const res = mockRes();
    errorHandler(err, mockReq(), res, () => {});
    assert.equal(res.statusCode, status);
    assert.equal(res.body.code, code);
    assert.equal(res.body.message, message);
    assert.equal(res.body.requestId, "req-test-123456");
  });
});

test("errorHandler exposes field errors for SequelizeValidationError", () => {
  const err = {
    name: "SequelizeValidationError",
    message: "Validation error",
    errors: [
      { path: "academic_year", message: "Academic year is required" },
      { path: "semester", message: "Semester must be I or II" },
    ],
  };
  const res = mockRes();
  errorHandler(err, mockReq(), res, () => {});
  assert.equal(res.statusCode, 400);
  assert.deepEqual(res.body.errors, [
    { field: "academic_year", message: "Academic year is required" },
    { field: "semester", message: "Semester must be I or II" },
  ]);
});

test("errorHandler never leaks an unknown exception message or stack", () => {
  const err = new Error("Cannot read properties of undefined (reading 'id') at /srv/app/index.js:9");
  err.stack = "Error: boom\n    at /home/user/campusproject/backend/app.js:1:1";
  const res = mockRes();
  errorHandler(err, mockReq(), res, () => {});
  assert.equal(res.statusCode, 500);
  assert.equal(res.body.message, SAFE_INTERNAL_MESSAGE);
  assert.equal(res.body.stack, undefined);
  assert.doesNotMatch(JSON.stringify(res.body), /home\/user|reading 'id'/);
});

test("errorHandler maps malformed JSON bodies to a readable 400", () => {
  const res = mockRes();
  errorHandler(new SyntaxError("Unexpected token } in JSON at position 4"), mockReq(), res, () => {});
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.code, "INVALID_JSON");
});

test("notFoundHandler reports the route without echoing internals", () => {
  const res = mockRes();
  notFoundHandler({ method: "GET", originalUrl: "/api/does-not-exist?x=1" }, res);
  assert.equal(res.statusCode, 404);
  assert.equal(res.body.code, "ROUTE_NOT_FOUND");
  assert.match(res.body.message, /GET \/api\/does-not-exist/);
});

/* ---------------------------------------------------------------- validation */

test("validateBody answers with a stable envelope: errors[] plus legacy details[]", () => {
  const schema = z.object({
    academic_year: z.string().min(1, "Academic year is required"),
    tuition_cost: z.string().regex(/^\d+(\.\d{2})?$/, "Must be a non-negative amount with 2 decimals"),
  });
  const req = { body: { academic_year: "", tuition_cost: "-5" } };
  const res = mockRes();

  validateBody(schema)(req, res, () => assert.fail("next() must not be called"));

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.success, false);
  assert.equal(res.body.code, "VALIDATION_ERROR");
  assert.equal(res.body.message, "Please review the highlighted fields and correct the information.");
  assert.equal(res.body.errors.length, 2);
  assert.deepEqual(res.body.details, res.body.errors);
  assert.deepEqual(
    res.body.errors.map((entry) => entry.field),
    ["academic_year", "tuition_cost"],
  );
});

test("humanizeField turns snake_case paths into readable labels", () => {
  assert.equal(humanizeField("department_id"), "Department ID");
  assert.equal(humanizeField("agreements.0.tuition_cost"), "Tuition cost");
  assert.equal(humanizeField(""), "This field");
});

test("humanizeValidationMessage replaces developer wording for users", () => {
  assert.equal(
    humanizeValidationMessage({ code: "invalid_type", path: ["department_id"], message: "Invalid input: expected string, received undefined" }),
    "Department ID is required.",
  );
  assert.equal(
    humanizeValidationMessage({ code: "too_small", origin: "string", path: ["code"], message: "Too small" }),
    "Code is too short.",
  );
  // A schema author's own message is preserved.
  assert.equal(
    humanizeValidationMessage({ code: "custom", path: ["semester"], message: "Semester must be I or II" }),
    "Semester must be I or II.",
  );
});
