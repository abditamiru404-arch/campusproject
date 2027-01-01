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

  // The HttpOnly cookie is the only session credential; never attach a
  // localStorage bearer token.
  return config;
});

const isAuthCall = (url = "") => /\/api\/auth\/(login|register|logout)/.test(url);
const onLoginPage = () => typeof window !== "undefined" && window.location.pathname.includes(LOGIN_PATH);

// Coalesce simultaneous 401 responses into one login redirect.
let redirecting = false;

const sendToLogin = () => {
  if (redirecting || typeof window === "undefined" || onLoginPage()) return;
  redirecting = true;
  localStorage.removeItem("user");
  localStorage.removeItem("token");
  const from = `${window.location.pathname}${window.location.search}`;
  // Explain the expired session and preserve the attempted destination.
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

    // Give callers one safe, consistent error message.
    if (typeof error === "object" && error !== null && !error.userMessage) {
      error.userMessage = getApiErrorMessage(error);
    }

    return Promise.reject(error);
  }
);

export default api;
