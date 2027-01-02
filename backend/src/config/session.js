const DEFAULT_SESSION_TTL = "1d";
const MS_PER_UNIT = {
  s: 1_000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
};

/** Parse the JWT duration forms used by jsonwebtoken into cookie milliseconds. */
export const sessionTtlToMilliseconds = (value) => {
  const raw = String(value ?? "").trim();
  const match = raw.match(/^(\d+)\s*(s|m|h|d)?$/i);
  if (!match) return null;

  const amount = Number(match[1]);
  if (!Number.isSafeInteger(amount) || amount <= 0) return null;

  // jsonwebtoken treats a bare number as seconds.
  const unit = (match[2] || "s").toLowerCase();
  const milliseconds = amount * MS_PER_UNIT[unit];
  return Number.isSafeInteger(milliseconds) ? milliseconds : null;
};

const configuredTtl = process.env.JWT_EXPIRES_IN?.trim() || DEFAULT_SESSION_TTL;

export const SESSION_JWT_EXPIRES_IN = sessionTtlToMilliseconds(configuredTtl)
  ? configuredTtl
  : DEFAULT_SESSION_TTL;

export const SESSION_COOKIE_MAX_AGE_MS =
  sessionTtlToMilliseconds(SESSION_JWT_EXPIRES_IN) ?? 86_400_000;
