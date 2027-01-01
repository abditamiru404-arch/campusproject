// Only non-sensitive profile fields are kept in localStorage for UI convenience.
// The JWT is delivered as an HttpOnly cookie and is never persisted here. Legacy
// keys are removed as well so an older version cannot leave a readable token behind.

const USER_KEY = "user";
const LEGACY_USER_KEY = "userData";
const STORAGE_KEYS = [USER_KEY, LEGACY_USER_KEY, "token", "accessToken", "refreshToken"];
const SENSITIVE_KEYS = new Set([
  "token",
  "accesstoken",
  "refreshtoken",
  "resettoken",
  "password",
  "passwordhash",
  "otphash",
  "authorization",
]);

const normalizeKey = (key) => String(key).toLowerCase().replace(/[-_]/g, "");

const scrubValue = (value) => {
  if (Array.isArray(value)) return value.map(scrubValue);
  if (!value || typeof value !== "object") return value;

  const safe = {};
  for (const [key, nestedValue] of Object.entries(value)) {
    if (!SENSITIVE_KEYS.has(normalizeKey(key))) safe[key] = scrubValue(nestedValue);
  }
  return safe;
};

const withoutCredentials = (userData) => {
  if (!userData || typeof userData !== "object" || Array.isArray(userData)) return null;
  return scrubValue(userData);
};

const clearStoredSession = () => {
  try {
    for (const key of STORAGE_KEYS) localStorage.removeItem(key);
  } catch {
    // Storage can be unavailable in private mode; the cookie session still works.
  }
};

export const saveUser = (userData) => {
  const safeUser = withoutCredentials(userData);
  if (!safeUser) return;
  try {
    localStorage.setItem(USER_KEY, JSON.stringify(safeUser));
    localStorage.removeItem(LEGACY_USER_KEY);
    // Remove tokens written by an older version, not just avoid writing new ones.
    for (const key of STORAGE_KEYS.slice(2)) localStorage.removeItem(key);
  } catch {
    // A storage failure must not break cookie-based authentication.
  }
};

export const getUser = () => {
  try {
    const current = localStorage.getItem(USER_KEY);
    const legacy = localStorage.getItem(LEGACY_USER_KEY);
    const raw = current || legacy;
    if (!raw) {
      // Clean up a standalone legacy token even when no profile is present.
      for (const key of STORAGE_KEYS.slice(2)) localStorage.removeItem(key);
      return null;
    }

    const parsed = JSON.parse(raw);
    const safeUser = withoutCredentials(parsed);
    if (!safeUser) return null;

    // Migrate legacy state and scrub credentials left by older versions. This
    // also removes credentials nested in a previously cached profile object.
    if (
      !current ||
      legacy ||
      JSON.stringify(safeUser) !== JSON.stringify(parsed)
    ) {
      saveUser(safeUser);
    }
    return safeUser;
  } catch {
    // Corrupt JSON must not leave a legacy token available for another caller.
    clearStoredSession();
    return null;
  }
};

export const getUserRole = () => getUser()?.role || null;

export const getUserName = () => getUser()?.name || null;

export const getToken = () => {
  // Kept for callers from the old bearer-token implementation. Authentication
  // now relies exclusively on the HttpOnly cookie.
  return null;
};

export const logout = () => {
  clearStoredSession();
};
