/**
 * Centralised, safe API error responses.
 *
 * The controllers in this codebase answer in several shapes and ~180 of them
 * return `error.message` directly (`res.status(500).json({ message: error.message })`).
 * Rewriting every handler would be a large, risky change, so the sanitising is
 * done once, here, for every JSON response:
 *
 *   · 5xx: the technical message is logged server-side and replaced with a safe
 *     sentence plus `code` and `requestId` — database text, stack traces, table
 *     or column names never leave the server;
 *   · 4xx: the message is kept (it is usually written for the user), unless it
 *     looks like a driver/SQL/stack message, in which case it is mapped to a
 *     safe equivalent (duplicate → 409, relation in use → 409, database down → 503);
 *   · `stack` and technical entries inside `errors`/`details` are always stripped;
 *   · every response carries `requestId` so support can find the server log line.
 *
 * Import `installErrorResponses(app)` once in `app.js`, before the routes.
 */
import { logFailure, looksTechnical } from "./requestContext.js";

export const SAFE_INTERNAL_MESSAGE =
  "Something went wrong while processing your request. Please try again. If the problem continues, contact the ICT office and quote the reference shown below.";

export const SAFE_DATABASE_UNAVAILABLE =
  "The service is temporarily unavailable. Please try again in a moment.";

export const SAFE_DUPLICATE =
  "This record already exists. Review the existing information before creating another one.";

export const SAFE_RELATED_RECORD =
  "This operation cannot be completed because a related record is missing or is still in use.";

const SAFE_REQUEST_UNREADABLE =
  "The request could not be read. Please refresh the page and try again.";

/**
 * One- or two-word answers ("Access denied", "Unauthorized") are technically
 * correct and practically useless. Controllers across the codebase still send
 * them, so they are widened in one place.
 */
const TERSE_MESSAGES = {
  "access denied": { code: "FORBIDDEN", message: "You do not have permission to perform this action." },
  forbidden: { code: "FORBIDDEN", message: "You do not have permission to perform this action." },
  unauthorized: { code: "NOT_SIGNED_IN", message: "You are not signed in. Please sign in to continue." },
  "not authorized": { code: "NOT_SIGNED_IN", message: "You are not signed in. Please sign in to continue." },
  "no token provided": { code: "NOT_SIGNED_IN", message: "You are not signed in. Please sign in to continue." },
  "invalid token": { code: "SESSION_EXPIRED", message: "Your session has expired. Please sign in again." },
  "user not found": { code: "NOT_FOUND", message: "The requested account could not be found." },
};

const SAFE_TIMEOUT = "The request took too long to complete. Please try again.";
const SAFE_CORS = "This application is not allowed to call the API from this address.";
const SAFE_TOO_LARGE = "The file or request is too large. Please reduce its size and try again.";

/** Sentences written for users — never replaced by the generic fallback. */
const SAFE_MESSAGES = new Set([
  SAFE_INTERNAL_MESSAGE,
  SAFE_DATABASE_UNAVAILABLE,
  SAFE_DUPLICATE,
  SAFE_RELATED_RECORD,
  SAFE_REQUEST_UNREADABLE,
  SAFE_TIMEOUT,
  SAFE_CORS,
  SAFE_TOO_LARGE,
]);

/** Driver/ORM message → safe, user-facing replacement + suggested status. */
export const classifyTechnicalMessage = (message) => {
  const text = String(message || "");

  if (/duplicate entry|unique constraint|SQLITE_CONSTRAINT.*unique|ER_DUP_ENTRY/i.test(text)) {
    return { message: SAFE_DUPLICATE, code: "DUPLICATE_RECORD", status: 409 };
  }
  if (
    /foreign key constraint|ER_NO_REFERENCED_ROW|ER_ROW_IS_REFERENCED|SQLITE_CONSTRAINT.*foreign/i.test(
      text,
    )
  ) {
    return { message: SAFE_RELATED_RECORD, code: "RELATED_RECORD", status: 409 };
  }
  if (/ECONNREFUSED|ENOTFOUND|ETIMEDOUT|SQLITE_CANTOPEN|SequelizeConnection/i.test(text)) {
    return { message: SAFE_DATABASE_UNAVAILABLE, code: "SERVICE_UNAVAILABLE", status: 503 };
  }
  if (/no such table|no such column|Unknown column|doesn't exist/i.test(text)) {
    return {
      message: "The information requested is not available right now. Please try again later.",
      code: "INFORMATION_UNAVAILABLE",
      status: 500,
    };
  }
  return null;
};

const stripTechnicalEntries = (list) => {
  if (!Array.isArray(list)) return undefined;
  const filtered = list.filter((entry) => !(entry && looksTechnical(entry.message)));
  return filtered.length ? filtered : undefined;
};

/**
 * Sanitises the JSON body of a response in place. Exported for tests; the
 * middleware below applies it to every response of the app.
 */
export const sanitizeBody = (req, res, body) => {
  if (!body || typeof body !== "object" || Array.isArray(body)) return body;

  const status = res.statusCode;
  const requestId = req.requestId || null;
  const original = typeof body.message === "string" ? body.message : undefined;
  const technical = original ? classifyTechnicalMessage(original) : null;
  const next = { ...body };

  // `errors` is the documented field-level shape; `details` is what the older
  // validation middleware returns. Keep both, minus anything technical.
  if (next.errors) {
    const cleaned = stripTechnicalEntries(next.errors);
    if (cleaned) next.errors = cleaned;
    else delete next.errors;
  }
  if (next.details) {
    const cleaned = stripTechnicalEntries(next.details);
    if (cleaned) next.details = cleaned;
    else delete next.details;
  }

  delete next.stack;

  if (status >= 500) {
    // Server-side failure: always generic, except a database outage, where
    // "temporarily unavailable" tells the user to retry later instead.
    const outage = technical && technical.status === 503 ? technical : null;
    return {
      success: false,
      code: body.code || outage?.code || "INTERNAL_ERROR",
      message: outage ? outage.message : SAFE_INTERNAL_MESSAGE,
      ...(next.errors ? { errors: next.errors } : {}),
      ...(requestId ? { requestId } : {}),
    };
  }

  if (technical) {
    const safe = technical;
    if (safe.status >= 500) {
      return {
        success: false,
        code: safe.code,
        message: safe.message,
        ...(requestId ? { requestId } : {}),
      };
    }
    return {
      ...next,
      success: false,
      code: next.code || safe.code,
      message: safe.message,
      ...(requestId ? { requestId } : {}),
    };
  }

  if (typeof original === "string" && TERSE_MESSAGES[original.trim().toLowerCase()]) {
    const widened = TERSE_MESSAGES[original.trim().toLowerCase()];
    return {
      ...next,
      success: false,
      code: next.code || widened.code,
      message: widened.message,
      ...(requestId ? { requestId } : {}),
    };
  }

  if (typeof original === "string" && looksTechnical(original)) {
    return {
      success: false,
      code: next.code || "REQUEST_FAILED",
      message:
        status === 404
          ? "The requested record could not be found."
          : "The request could not be completed. Please check the information and try again.",
      ...(requestId ? { requestId } : {}),
    };
  }

  return { ...next, ...(requestId ? { requestId } : {}) };
};

/** Wraps `res.json` so every handler — old or new — answers safely. */
export const errorResponseSanitizer = (req, res, next) => {
  const originalJson = res.json.bind(res);

  res.json = (body) => {
    let safeBody = body;
    try {
      safeBody = sanitizeBody(req, res, body);
    } catch {
      // Sanitising must never break a response.
      safeBody = body;
    }

    // Routine 400/404 answers (form validation, unknown route) are not incidents;
    // they are logged by Morgan and would drown the signal.
    const status = res.statusCode;
    if (status >= 500 || (status >= 401 && status !== 404)) {
      logFailure(req, res, {
        status: res.statusCode,
        code: safeBody?.code,
        detail: body?.message || body?.error || null,
        type: "response",
      });
    }

    return originalJson(safeBody);
  };

  next();
};

/** Catch-all 404 for unmatched routes. */
export const notFoundHandler = (req, res) => {
  res.status(404).json({
    success: false,
    code: "ROUTE_NOT_FOUND",
    message: `No API endpoint matches ${req.method} ${req.originalUrl.split("?")[0]}.`,
  });
};

/**
 * Final error handler.
 *
 * Express only reaches it when a handler calls `next(err)` or throws (the
 * codebase mostly answers inline, which the sanitiser above covers). Sequelize
 * and body-parser errors are mapped here so they never surface as raw text.
 */
export const errorHandler = (err, req, res, _next) => {
  const type = err?.name || "Error";
  let status = Number(err?.statusCode || err?.status) || 500;
  let code = err?.code || "INTERNAL_ERROR";
  let message = err?.message || SAFE_INTERNAL_MESSAGE;
  let errors;

  switch (type) {
    case "SequelizeUniqueConstraintError":
      status = 409;
      code = "DUPLICATE_RECORD";
      message = SAFE_DUPLICATE;
      break;
    case "SequelizeForeignKeyConstraintError":
      status = 409;
      code = "RELATED_RECORD";
      message = SAFE_RELATED_RECORD;
      break;
    case "SequelizeValidationError":
      status = 400;
      code = "VALIDATION_ERROR";
      message = "Please review the highlighted fields and correct the information.";
      errors = (err.errors || []).map((issue) => ({
        field: issue.path || issue.field || "",
        message: issue.message,
      }));
      break;
    case "SequelizeConnectionError":
    case "SequelizeConnectionRefusedError":
    case "SequelizeConnectionTimedOutError":
    case "SequelizeHostNotFoundError":
      status = 503;
      code = "SERVICE_UNAVAILABLE";
      message = SAFE_DATABASE_UNAVAILABLE;
      break;
    case "SequelizeTimeoutError":
      status = 504;
      code = "TIMEOUT";
      message = SAFE_TIMEOUT;
      break;
    case "SyntaxError":
      // body-parser JSON failure
      status = 400;
      code = "INVALID_JSON";
      message = SAFE_REQUEST_UNREADABLE;
      break;
    case "Error":
      if (/CORS/i.test(err.message || "")) {
        status = 403;
        code = "CORS_BLOCKED";
        message = SAFE_CORS;
      }
      break;
    default:
      break;
  }

  if (err?.type === "entity.too.large") {
    status = 413;
    code = "PAYLOAD_TOO_LARGE";
    message = SAFE_TOO_LARGE;
  }

  // Anything still carrying driver detail is replaced before it leaves the server.
  const classified = classifyTechnicalMessage(message);
  if (classified) {
    status = classified.status;
    code = classified.code;
    message = classified.message;
  }
  if (status >= 500 && !classified && !SAFE_MESSAGES.has(message)) {
    message = SAFE_INTERNAL_MESSAGE;
  }
  if (looksTechnical(message)) {
    message = status >= 500 ? SAFE_INTERNAL_MESSAGE : SAFE_RELATED_RECORD;
  }

  logFailure(req, res, { status, code, detail: err?.stack || err?.message, type });

  if (res.headersSent) return;

  res.status(status).json({
    success: false,
    code,
    message,
    ...(errors ? { errors } : {}),
    ...(req.requestId ? { requestId: req.requestId } : {}),
  });
};

/** Install request id, sanitising and the terminal handlers in the right order. */
export const installErrorResponses = (app, { requestContext }) => {
  app.use(requestContext);
  app.use(errorResponseSanitizer);
};

export default installErrorResponses;
