/**
 * Reusable Zod validation middleware helpers for Express request body, query, and params.
 *
 * The response contract is stable and consumed by `frontend/src/utils/apiError.js`:
 *   { success: false, code: "VALIDATION_ERROR", message, errors: [{ field, message }], details: [...] }
 *
 * `errors` is the documented name; `details` is kept because older code and tests
 * already read it. Both hold the same list.
 */

/** `department_id` → "Department ID" — a label a person can read. */
export const humanizeField = (field = "") => {
  const segment = String(field).split(".").pop() || "";
  const words = segment.replace(/[_-]+/g, " ").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "This field";
  return words
    .map((word, index) => {
      if (index > 0 && word.length <= 3) return word.toUpperCase();
      return index === 0 ? word.charAt(0).toUpperCase() + word.slice(1) : word;
    })
    .join(" ");
};

/**
 * Zod's default type/size messages are written for developers
 * ("Invalid input: expected string, received undefined"). Schemas that pass an
 * explicit message keep it; the generic ones are reworded for users here.
 */
export const humanizeValidationMessage = (issue) => {
  const label = humanizeField(issue.field || issue.path?.join(".") || "");
  const message = issue.message || "";

  if (issue.code === "invalid_type") {
    const received = issue.received ?? issue.input;
    if (received === undefined || received === null || received === "") {
      return `${label} is required.`;
    }
    return `${label} is not in the expected format.`;
  }
  if (issue.code === "too_small") {
    const kind = issue.origin ?? issue.type;
    return kind === "string" || kind === "array"
      ? `${label} is too short.`
      : `${label} is below the allowed minimum.`;
  }
  if (issue.code === "too_big") {
    const kind = issue.origin ?? issue.type;
    return kind === "string" || kind === "array"
      ? `${label} is too long.`
      : `${label} is above the allowed maximum.`;
  }
  if (issue.code === "invalid_format" || issue.code === "invalid_string") {
    return `${label} is not in the expected format.`;
  }
  if (issue.code === "invalid_enum_value" || issue.code === "invalid_value") {
    return issue.options?.length
      ? `${label} must be one of: ${issue.options.join(", ")}.`
      : `${label} has an invalid value.`;
  }
  if (/^(Invalid input|Required|Expected|Unrecognized)/i.test(message)) {
    return `${label} is not valid. Check the value and try again.`;
  }
  return message ? message.replace(/\.?$/, ".") : `${label} is not valid.`;
};

const formatValidationError = (res, issues) => {
  const details = issues.map((issue) => ({
    field: (issue.path || []).join("."),
    message: humanizeValidationMessage(issue),
  }));
  return res.status(400).json({
    success: false,
    code: "VALIDATION_ERROR",
    // Headline asks the user to fix the form; the per-field messages below it
    // carry the specifics, so a long Zod message never becomes the alert.
    message: "Please review the highlighted fields and correct the information.",
    details,
    errors: details,
  });
};

export const validateBody = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    return formatValidationError(res, result.error.issues);
  }
  req.body = result.data;
  next();
};

export const validateQuery = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.query);
  if (!result.success) {
    return formatValidationError(res, result.error.issues);
  }
  req.query = result.data;
  next();
};

export const validateParams = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.params);
  if (!result.success) {
    return formatValidationError(res, result.error.issues);
  }
  req.params = result.data;
  next();
};
