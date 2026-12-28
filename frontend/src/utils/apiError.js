/**
 * One place that turns an axios/network failure into something a student,
 * registrar or finance officer can act on.
 *
 * Why this exists: pages used to read `err.response?.data?.message` inline,
 * which quietly produced `undefined` for every response that did not carry a
 * `message` (Express HTML pages, bare arrays, 204s, timeouts). Every screen now
 * calls `getApiErrorMessage(error, fallback)` so the same failure reads the
 * same way everywhere.
 *
 * Rules:
 *   · the backend message is used when it is written for a person;
 *   · technical text (SQL, driver, stack, HTML, JSON blobs) is never shown;
 *   · the HTTP status decides the fallback, so 401/403/404/409/429/5xx read
 *     differently instead of collapsing into one message;
 *   · validation responses surface the first field-level message;
 *   · 5xx answers include the backend `requestId` as a reference.
 */

/** Text that is internal plumbing, not a sentence for a user. */
const TECHNICAL_PATTERN =
  /(SQLITE_|ER_[A-Z_]{2,}|Sequelize|SQLSTATE|ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENOTFOUND|node_modules|no such (table|column)|Unknown column|foreign key constraint|duplicate entry|undefined is not|Cannot read propert|at Object\.|at async |module:\/\/|\/home\/|\/src\/|\.js:\d+|<html|<!doctype)/i;

/** Messages keyed by the backend `code` — more precise than the status alone. */
const CODE_MESSAGES = {
  NOT_SIGNED_IN: "You are not signed in. Please sign in to continue.",
  SESSION_EXPIRED: "Your session has expired. Please sign in again.",
  FORBIDDEN: "You do not have permission to perform this action.",
  VALIDATION_ERROR: "Please review the highlighted fields and correct the information.",
  DUPLICATE_RECORD: "This record already exists. Review the existing information before creating another one.",
  RELATED_RECORD: "This cannot be completed because a related record is missing or is still in use.",
  SERVICE_UNAVAILABLE: "The service is temporarily unavailable. Please try again in a moment.",
  INTERNAL_ERROR: "The server could not complete the request. Please try again shortly.",
  INFORMATION_UNAVAILABLE: "This information is not available right now. Please try again later.",
  ROUTE_NOT_FOUND: "This part of the system is not available. Please refresh the page and try again.",
  CORS_BLOCKED: "This application is not allowed to talk to the server from this address.",
  INVALID_JSON: "The request could not be read. Please refresh the page and try again.",
  TERM_READ_ONLY: "The academic term is closed for changes. Ask the registrar to reopen it.",
  TIMEOUT: "The request took too long to complete. Please try again.",
  PAYLOAD_TOO_LARGE: "The file is too large. Please choose a smaller one.",
  ACCOUNT_INACTIVE: "This account is inactive. Contact the SIS administrator.",
};

/** Fallbacks per status. Deliberately different: a 403 is not a 404. */
const STATUS_MESSAGES = {
  400: "Some of the information sent was not accepted. Check the form and try again.",
  401: "Your session has expired. Please sign in again.",
  403: "You do not have permission to perform this action.",
  404: "The requested record could not be found. It may have been removed.",
  408: "The request timed out. Please try again.",
  409: "This record conflicts with existing data.",
  413: "The file is too large. Please choose a smaller one.",
  422: "Some of the submitted values are not valid for the active academic term.",
  423: "This record is locked and cannot be changed right now.",
  429: "Too many requests. Please wait a moment and try again.",
  500: "The server could not complete the request. Please try again shortly.",
  502: "The server is being updated. Please try again in a moment.",
  503: "The service is temporarily unavailable. Please try again in a moment.",
  504: "The server took too long to respond. Please try again.",
};

const DEFAULT_FALLBACK = "Something went wrong. Please try again.";

/** A message is only shown when it reads like a sentence, not like a dump. */
export const isUserFacingMessage = (value) => {
  if (typeof value !== "string") return false;
  const text = value.trim();
  if (!text || text.length > 300) return false;
  if (/^[[{<]/.test(text)) return false;
  return !TECHNICAL_PATTERN.test(text);
};

const collapseSpaces = (text) => String(text).trim().replace(/\s+/g, " ");

/** Normalise `errors[]` (current) and `details[]` (legacy) into `{field: message}`. */
export const getFieldErrors = (error) => {
  const data = error?.response?.data;
  const list = Array.isArray(data?.errors) ? data.errors : Array.isArray(data?.details) ? data.details : [];
  const fields = {};
  list.forEach((entry) => {
    const field = entry?.field || entry?.path || entry?.param;
    const message = entry?.message;
    if (field && isUserFacingMessage(message)) fields[field] = collapseSpaces(message);
    else if (message && isUserFacingMessage(message) && !fields.__form) fields.__form = collapseSpaces(message);
  });
  return fields;
};

export const isCanceledRequest = (error) =>
  error?.code === "ERR_CANCELED" || error?.name === "CanceledError" || error?.name === "AbortError";

/**
 * Full description of a failure, for pages that want more than a sentence
 * (e.g. to mark fields, to decide whether "Retry" makes sense).
 */
export const getApiErrorDetails = (error, fallback = DEFAULT_FALLBACK) => {
  const base = {
    message: fallback || DEFAULT_FALLBACK,
    status: null,
    code: null,
    fieldErrors: {},
    requestId: null,
    isSessionError: false,
    isPermissionError: false,
    isValidationError: false,
    isRetryable: false,
    isCanceled: false,
  };

  if (!error) return base;

  if (isCanceledRequest(error)) {
    return { ...base, isCanceled: true, message: "" };
  }

  // No response: the request never reached the API (or was cut off).
  if (!error.response) {
    const code = error.code;
    if (code === "ECONNABORTED" || code === "ETIMEDOUT") {
      return {
        ...base,
        code: "TIMEOUT",
        isRetryable: true,
        message: "The server took too long to respond. Check your connection and try again.",
      };
    }
    if (code === "ERR_NETWORK" || code === "ERR_CONNECTION_REFUSED") {
      return {
        ...base,
        code: "NETWORK",
        isRetryable: true,
        message:
          typeof navigator !== "undefined" && navigator.onLine === false
            ? "You appear to be offline. Reconnect and try again."
            : "Cannot reach the server. Check your connection and try again.",
      };
    }
    return {
      ...base,
      code: code || "NETWORK",
      isRetryable: true,
      message: isUserFacingMessage(error.message) ? collapseSpaces(error.message) : base.message,
    };
  }

  const { status, data, headers } = error.response;
  const fieldErrors = getFieldErrors(error);
  const requestId =
    (data && typeof data === "object" && data.requestId) || headers?.["x-request-id"] || null;
  const serverMessage = typeof data === "string" ? null : data?.message || data?.error || data?.msg || null;
  const code = (data && typeof data === "object" && data.code) || null;

  let message =
    (isUserFacingMessage(serverMessage) && collapseSpaces(serverMessage)) ||
    CODE_MESSAGES[code] ||
    STATUS_MESSAGES[status] ||
    (isUserFacingMessage(data) ? collapseSpaces(data) : null);

  // A validation answer carries the actionable line in the field list.
  if (!message && Object.keys(fieldErrors).length) {
    message = fieldErrors.__form || Object.values(fieldErrors)[0];
  }
  if (!message && status >= 500) message = STATUS_MESSAGES[500];
  if (!message) message = base.message;

  // The reference lets support find the server log line for this exact failure.
  if (status >= 500 && requestId) {
    message = `${message} (Reference: ${requestId})`;
  }

  return {
    ...base,
    message,
    status,
    code,
    fieldErrors,
    requestId,
    isSessionError: status === 401,
    isPermissionError: status === 403,
    isValidationError: status === 400 || status === 422,
    isRetryable: status >= 500 || status === 408 || status === 429,
  };
};

/**
 * The one function pages call.
 * @param {unknown} error axios error (or anything thrown)
 * @param {string} fallback sentence to use when nothing better is known
 */
export const getApiErrorMessage = (error, fallback = DEFAULT_FALLBACK) =>
  getApiErrorDetails(error, fallback).message;

export default getApiErrorMessage;
