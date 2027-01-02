import rateLimit from "express-rate-limit";

// This opt-in is for a developer's local browser only. Production always
// keeps both limiters, even if the environment variable is misconfigured.
const skipLocalRateLimits =
  process.env.NODE_ENV !== "production" &&
  process.env.LOCAL_DEV_DISABLE_RATE_LIMITS === "true";

export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 500,
  skip: () => process.env.NODE_ENV === "test" || skipLocalRateLimits,
  message: {
    message: "Too many requests from this IP, please try again later."
  }
});

// 5 attempts / 15 min per IP is the production rule. Development raises the
// ceiling: testing the seeded actors alone means eight sign-ins in a row, and
// a 429 on the sixth looked like "the login button stopped working".
const LOGIN_ATTEMPT_LIMIT =
  Number(process.env.LOGIN_RATE_LIMIT_MAX) ||
  (process.env.NODE_ENV === "production" ? 5 : 20);

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: LOGIN_ATTEMPT_LIMIT,
  skip: () => process.env.NODE_ENV === "test" || skipLocalRateLimits,
  message: {
    success: false,
    code: "RATE_LIMITED",
    message: "Too many sign-in attempts. Please wait a few minutes and try again."
  }
});
