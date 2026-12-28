import axios from "axios";
import { getApiErrorMessage } from "../utils/apiError.js";

const LOGIN_PATH = "/LoginPage";

const api = axios.create({
  // Empty base URL = same origin, proxied by Vite in development and by the
  // web server in production. Never hard-code localhost here.
  baseURL: import.meta.env.VITE_API_BASE_URL || "",
  withCredentials: true,
  timeout: 30000,
  headers: {
    "Content-Type": "application/json",
  },
});

const createRequestId = () => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
};

api.interceptors.request.use((config) => {
  // Correlates the browser request with the backend log line ("Reference: …").
  if (!config.headers["X-Request-Id"]) {
    config.headers["X-Request-Id"] = createRequestId();
  }

  // The SIS authenticates with the httpOnly cookie; a few pages still keep a
  // bearer token in localStorage. Send it when it exists so those flows keep
  // working — the backend prefers the cookie.
  const token = typeof localStorage !== "undefined" ? localStorage.getItem("token") : null;
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

const isAuthCall = (url = "") => /\/api\/auth\/(login|register|logout)/.test(url);
const onLoginPage = () => typeof window !== "undefined" && window.location.pathname.includes(LOGIN_PATH);

// One redirect for a burst of 401s: a dashboard fires five requests, the user
// should still land on the login page once, and come back to where they were.
let redirecting = false;

const sendToLogin = () => {
  if (redirecting || typeof window === "undefined" || onLoginPage()) return;
  redirecting = true;
  localStorage.removeItem("user");
  localStorage.removeItem("token");
  const from = `${window.location.pathname}${window.location.search}`;
  // `reason` makes the login page say why the user is back here; a silent
  // redirect looked like the sign-in had done nothing at all.
  const params = new URLSearchParams({ reason: "expired" });
  if (from && from !== "/") params.set("from", from);
  window.location.assign(`${LOGIN_PATH}?${params.toString()}`);
};

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url || "";

    // A 401 from the sign-in form is a wrong password, not an expired session.
    if (status === 401 && !isAuthCall(url)) {
      sendToLogin();
    }

    // Keep the mapped sentence on the error so callers that log or display it
    // never have to re-implement the rules (and never show a raw DB message).
    if (typeof error === "object" && error !== null && !error.userMessage) {
      error.userMessage = getApiErrorMessage(error);
    }

    return Promise.reject(error);
  }
);

export default api;
