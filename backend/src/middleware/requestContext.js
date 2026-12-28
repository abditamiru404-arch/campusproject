/**
 * Request context + safe error logging.
 *
 * Every request gets a correlation id that is:
 *   · echoed in the `X-Request-Id` response header,
 *   · included in every error body (`requestId`), so a user can quote it,
 *   · logged with the technical detail that must never reach the client.
 *
 * Logging rules (see docs/audits/API_INTEGRATION_ERROR_REPORT.md):
 *   · log the error type, method, path, status, request id and user id;
 *   · never log passwords, tokens, cookies or whole request bodies.
 */
import crypto from "crypto";

const SENSITIVE_PATHS = [/\/auth\/login/i, /reset-password/i, /\/profile\/upload/i];

/** Mask anything that looks like a credential if a body or URL is ever logged. */
export const redact = (value) => {
  if (value === null || value === undefined) return value;
  const text = String(value);
  if (text.length > 300) return `${text.slice(0, 300)}…`;
  return text.replace(/(password|token|secret|authorization|cookie)\s*[:=]\s*\S+/gi, "$1=[redacted]");
};

export const requestContext = (req, res, next) => {
  const incoming = req.headers["x-request-id"];
  const requestId =
    typeof incoming === "string" && /^[\w-]{6,64}$/.test(incoming)
      ? incoming
      : crypto.randomUUID();

  req.requestId = requestId;
  res.locals.requestId = requestId;
  res.setHeader("X-Request-Id", requestId);
  next();
};

/**
 * Structured operational log for failures.
 *
 * `detail` is the internal reason (database message, stack, validation issue).
 * It goes to the server log only — never to the HTTP response.
 */
export const logFailure = (req, res, { status, detail, code, type } = {}) => {
  const payload = {
    type: type || "api_error",
    requestId: req.requestId || res?.locals?.requestId || null,
    method: req.method,
    path: (req.originalUrl || req.url || "").split("?")[0],
    status: status ?? res?.statusCode ?? 500,
    code: code || null,
    userId: req.user?.uid ?? null,
    role: req.user?.role ?? null,
    detail: redact(detail),
  };

  // Never log the body of an authentication or password-reset request.
  const suspicious = SENSITIVE_PATHS.some((pattern) => pattern.test(payload.path));
  if (suspicious) {
    delete payload.detail;
  }

  const line = JSON.stringify(payload);
  if (payload.status >= 500) console.error(line);
  else console.warn(line);
};

/** True when a message contains driver, SQL, stack or filesystem detail. */
export const looksTechnical = (message) =>
  typeof message === "string" &&
  /(SQLITE_|ER_[A-Z_]{2,}|Sequelize|SQLSTATE|ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENOTFOUND|node_modules|no such (table|column)|Unknown column|foreign key constraint|duplicate entry|at Object\.|at async |module:\/\/|\/home\/|\/src\/|\.js:\d+)/i.test(
    message,
  );

export default requestContext;
