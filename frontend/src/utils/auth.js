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
// The JWT itself is also delivered as an HTTP-only cookie by the backend. The
// copy kept in `localStorage` is retained only for backward compatibility with
// pages that still send `Authorization: Bearer`; prefer the cookie.

const USER_KEY = "user";
const LEGACY_USER_KEY = "userData";
const TOKEN_KEY = "token";

export const saveUser = (userData) => {
  if (!userData) return;
  try {
    localStorage.setItem(USER_KEY, JSON.stringify(userData));
    if (userData.token) {
      localStorage.setItem(TOKEN_KEY, userData.token);
    }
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
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

export const logout = () => {
  try {
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(LEGACY_USER_KEY);
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore
  }
};
