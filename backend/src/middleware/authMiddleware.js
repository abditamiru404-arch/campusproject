import jwt from "jsonwebtoken";
import { hasAllowedRole } from "./scopeMiddleware.js";

export const authMiddleware = (req, res, next) => {
  // The session is cookie-only. Accepting a bearer token here would make the
  // frontend's localStorage migration cosmetic and would let old clients bypass
  // the HttpOnly session policy.
  const token = req.cookies?.token;

  if (!token) {
    return res.status(401).json({
      success: false,
      code: "NOT_SIGNED_IN",
      message: "You are not signed in. Please sign in to continue.",
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch {
    return res.status(401).json({
      success: false,
      code: "SESSION_EXPIRED",
      message: "Your session has expired. Please sign in again.",
    });
  }
};

export const authorizeRoles = (...allowedRoles) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      code: "NOT_SIGNED_IN",
      message: "You are not signed in. Please sign in to continue.",
    });
  }

  if (!hasAllowedRole(req.user, allowedRoles)) {
    return res.status(403).json({
      success: false,
      code: "FORBIDDEN",
      // The allowed roles are for the log, not for the person on the page.
      message: "You do not have permission to perform this action.",
    });
  }

  next();
};

export const adminMiddleware = authorizeRoles("Admin");
export const adminOrFacultyMiddleware = authorizeRoles("Admin", "Faculty");

export { isCollegeRegistrar } from "./scopeMiddleware.js";
