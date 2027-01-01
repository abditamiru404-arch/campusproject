// src/middleware/featureGuard.js
import {FeatureFlag} from "../model/FeatureFlag.js";

export const featureGuard = (featureKey) => {
  return async (req, res, next) => {
    try {
      const feature = await FeatureFlag.findByPk(featureKey);

      if (!feature || !feature.is_active) {
        return res.status(403).json({
          success: false,
          code: "FEATURE_DISABLED",
          message: "Feature is currently disabled",
        });
      }

      return next();
    } catch (error) {
      // A flag-store outage must not accidentally enable a protected feature.
      // Keep driver details in the server log and return a safe response.
      console.error("Feature flag lookup failed:", error.message);
      return res.status(503).json({
        success: false,
        code: "FEATURE_UNAVAILABLE",
        message: "This feature is temporarily unavailable. Please try again later.",
      });
    }
  };
};
