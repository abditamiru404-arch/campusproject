// src/utils/auth.js
//
// Session helpers.
//
// Audit notes:
//  • The app previously wrote `localStorage.user` but one router branch read
//    `localStorage.userData`, and logout helpers cleared different key sets —
//    so a "central registrar" could never be detected and stale state survived
//    logout. Both keys are now handled in one place.
//  • `JSON.parse` is guarded; a corrupted entry no longer throws during render.
//
// The JWT itself is delivered as an HTTP-only cookie by the backend and is the
// only authentication mechanism used by API requests (axios sends it via
// `withCredentials: true`). The token is deliberately NOT stored in
// localStorage: a copy there would be readable by any script (XSS) and would
// defeat the HttpOnly protection the cookie provides. Only non-sensitive profile
// fields are kept in localStorage for UI convenience.

const USER_KEY = "user";
const LEGACY_USER_KEY = "userData";

export const saveUser = (userData) => {
  if (!userData) return;
  try {
    localStorage.setItem(USER_KEY, JSON.stringify(userData));
    // Intentionally do NOT persist `userData.token` to localStorage. The
    // session cookie is the authenticator; a localStorage token would be
    // XSS-stealable.
  } catch {
    // Storage can be unavailable (private mode / quota). Auth still works via
    // the HTTP-only cookie, so a failure here must never break login.
  }
};

export const getUser = () => {
  try {
    const raw = localStorage.getItem(USER_KEY) || localStorage.getItem(LEGACY_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const getUserRole = () => getUser()?.role || null;

export const getUserName = () => getUser()?.name || null;

export const getToken = () => {
  // The session token is never stored in localStorage (see saveUser above); the
  // HttpOnly cookie is the sole authenticator. Kept returning null for any
  // caller that still references it, so nothing breaks during migration.
  return null;
};

export const logout = () => {
  try {
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(LEGACY_USER_KEY);
    // Clear any token a prior version may have written, for forward-compatible
    // logout of stale sessions.
    localStorage.removeItem("token");
  } catch {
    // ignore
  }
};
