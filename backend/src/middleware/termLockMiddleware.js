import { assertTermAllowsMutation, LifecycleError } from "../policies/lifecyclePolicy.js";

/**
 * Express middleware factory enforcing active-term write locks on sections/terms.
 * Allows GET/HEAD/OPTIONS in Read-Only Archive mode for closed terms; blocks mutations with 403 TERM_READ_ONLY.
 */
export const requireActiveTermForWrite = (operation = "GRADING") => (req, res, next) => {
  try {
    const isReadOnlyMethod =
      req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS";
    if (isReadOnlyMethod) return next();

    const term = req.term || req.section?.Semester || req.section?.Phase1AcademicTerm;
    assertTermAllowsMutation(term, operation);
    next();
  } catch (err) {
    return res.status(err.statusCode || 403).json({
      success: false,
      code: err.code || "TERM_READ_ONLY",
      message: err.message,
    });
  }
};

/**
 * Centralized Express error handler mapping LifecycleError and Sequelize errors
 * to consistent HTTP status codes (400, 403, 404, 409, 422, 500).
 */
export const mapDomainError = (res, err) => {
  if (err instanceof LifecycleError || err?.statusCode) {
    return res.status(err.statusCode || 400).json({
      success: false,
      code: err.code || "DOMAIN_ERROR",
      message: err.message,
    });
  }
  if (err?.name === "SequelizeUniqueConstraintError") {
    return res.status(409).json({
      success: false,
      code: "DUPLICATE_RECORD",
      message: err.errors?.[0]?.message || "Duplicate record violates unique constraint",
    });
  }
  if (err?.name === "SequelizeValidationError") {
    return res.status(400).json({
      success: false,
      code: "VALIDATION_ERROR",
      message: err.errors?.[0]?.message || err.message,
    });
  }
  if (err?.name === "SequelizeForeignKeyConstraintError") {
    return res.status(400).json({
      success: false,
      code: "INVALID_REFERENCE",
      message: "Referenced parent record does not exist",
    });
  }
  console.error("Unhandled Domain Error:", err);
  return res.status(500).json({
    success: false,
    code: "INTERNAL_ERROR",
    message: "Internal server error",
  });
};
