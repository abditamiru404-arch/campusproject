import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { ArrowLeft, Eye, EyeOff, Loader2, LockKeyhole, UserRound } from "lucide-react";
import api from "../api/axios.js";
import ThemeButton from "../ui/Buttons/ThemeButton.jsx";
import { getUser, getUserRole, logout, saveUser } from "../utils/auth.js";
import { getDashboardPath } from "../utils/roles.js";
import { getApiErrorMessage } from "../utils/apiError.js";
import { BRANDING } from "../config/branding.js";

/**
 * Sign-in page.
 *
 * Preserved: react-hook-form usage, the existing `/api/auth/login` contract,
 * the back button and the forgot-password link.
 *
 * Fixed:
 *  • role → landing page now goes through `getDashboardPath`, so registrars and
 *    department heads no longer navigate to `undefined`.
 *  • a redirect started by ProtectedRoute (`location.state.from`) is honoured.
 *  • double submits are blocked while the request is in flight.
 *  • the whole login response is persisted (scope_type, college_id, …), which
 *    the sidebar and profile links depend on.
 *  • differentiate-but-don't-leak messaging: a 404/401 both read as a normal
 *    credential failure, because the backend's "User not found" vs "Invalid
 *    credentials" split enables username enumeration.
 *  • responsive two-column layout with an institutional identity panel that
 *    collapses away below `lg`.
 */
/**
 * Where to go after signing in. Accepts the router state set by ProtectedRoute
 * and the `?from=` parameter the API client adds on an expired session, but only
 * for in-app paths — never an external URL.
 */
const resolveRedirectTarget = (location, searchParams, role) => {
  const candidate = location.state?.from || searchParams.get("from");
  if (typeof candidate === "string" && candidate.startsWith("/") && !candidate.startsWith("//")) {
    return candidate;
  }
  return getDashboardPath(role);
};

function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const {
    register,
    handleSubmit,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm({ mode: "onSubmit" });

  /**
   * Pressing Enter on an empty or half-filled form used to look like a dead
   * button when the browser autofilled a field without telling React. The
   * summary below is shown for any invalid submit, not just field-level rules.
   */
  const onInvalid = (invalid) => {
    const first = Object.values(invalid || {}).find((entry) => entry?.message);
    setError("general", {
      type: "manual",
      message: first?.message || "Please enter your username and password.",
    });
  };

  const [showPassword, setShowPassword] = useState(false);

  /**
   * A cached role in localStorage is not proof of a session. Navigating on it
   * blindly caused a bounce loop: dashboard guard → /api/auth/me 401 → back to
   * the login page → cached role still present → dashboard again. The session is
   * therefore confirmed against the API first, and a stale one is cleared here
   * (silently, on the login page, where the user already is).
   */
  useEffect(() => {
    const cachedRole = getUserRole();
    if (!cachedRole) return undefined;

    let cancelled = false;
    (async () => {
      try {
        const res = await api.get("/api/auth/me");
        if (cancelled) return;
        saveUser({ ...(getUser() || {}), ...(res.data || {}) });
        navigate(getDashboardPath(res.data?.role || cachedRole), { replace: true });
      } catch {
        if (cancelled) return;
        logout();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [navigate]);

  // Explain why the user is back here instead of on their dashboard.
  useEffect(() => {
    const reason = searchParams.get("reason") || location.state?.reason || (location.state?.sessionExpired ? "expired" : null);
    if (!reason) return;
    setError("general", {
      type: "manual",
      message:
        reason === "unreachable"
          ? "The server could not confirm your session. Check your connection, then sign in again."
          : "Your session has expired. Please sign in again to continue where you left off.",
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onSubmit = async (data) => {
    clearErrors();
    try {
      const res = await api.post("/api/auth/login", {
        username: data.username.trim(),
        password: data.password,
      });

      saveUser(res.data);

      // Verify the session the server just issued before leaving the page. If the
      // browser refused the cookie (an embedded/iframe context, a different host
      // or a blocking extension) every following request would 401 and the user
      // would be bounced back here with no explanation. The API also returns the
      // token in the body, which the client sends as a Bearer header, so this
      // check passes even when cookies are blocked.
      try {
        await api.get("/api/auth/me");
      } catch (verifyError) {
        setError("general", {
          type: "manual",
          message:
            "You signed in, but the session could not be confirmed. Allow cookies for this site (or open it in its own browser tab) and try again.",
        });
        console.error("Post-login session verification failed:", verifyError);
        return;
      }

      const redirectTarget = resolveRedirectTarget(location, searchParams, res.data?.role);
      if (redirectTarget === "/LoginPage") {
        // The account signed in but has no dashboard mapped. Saying so is
        // better than redirecting back here, which would loop.
        setError("general", {
          type: "manual",
          message:
            "Your account signed in, but no dashboard is configured for its role. Contact the SIS administrator.",
        });
        return;
      }

      navigate(redirectTarget, { replace: true });
    } catch (err) {
      const status = err.response?.status;

      if (status === 401 || status === 404) {
        setError("general", {
          type: "manual",
          message: "Incorrect username or password. Please try again.",
        });
      } else if (status === 403) {
        // The backend answers 403 with code ACCOUNT_INACTIVE and a readable
        // sentence; show that rather than a generic permission message.
        setError("general", { type: "manual", message: getApiErrorMessage(err) });
      } else if (status === 429) {
        setError("general", {
          type: "manual",
          message: "Too many sign-in attempts. Please wait a few minutes and try again.",
        });
      } else {
        setError("general", { type: "manual", message: getApiErrorMessage(err, "Sign-in failed.") });
      }
    }
  };

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-[var(--bg-tertiary)] px-4 py-8">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--surface-raised)] shadow-lg md:grid-cols-2">
        {/* Institutional identity panel — decorative, hidden on small screens */}
        <aside
          aria-hidden="true"
          className="hidden flex-col justify-between bg-[var(--brand-800)] p-8 text-white md:flex"
        >
          <div>
            <div className="mb-6 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-md bg-white/15 text-sm font-bold">
                {BRANDING.abbreviation}
              </span>
              <div>
                <p className="text-sm font-semibold leading-tight">{BRANDING.institution}</p>
                <p className="text-xs text-white/70">{BRANDING.system}</p>
              </div>
            </div>
            <p className="text-2xl font-semibold leading-snug">
              Academic records, attendance and results in one place.
            </p>
            <p className="mt-3 text-sm leading-relaxed text-white/75">
              {BRANDING.motto}. Access is role-based: administrators govern the
              institution, registrars manage records, faculty teach and grade, and
              students track their own progress.
            </p>
          </div>

          <ul className="mt-8 space-y-2 text-xs text-white/70">
            <li>• Single sign-on for every academic role</li>
            <li>• Read-only archive for closed semesters</li>
            <li>• Supports keyboard and screen-reader navigation</li>
          </ul>
        </aside>

        {/* Form panel */}
        <div className="p-6 sm:p-8">
          <div className="mb-6 flex items-center justify-between">
            <button
              type="button"
              onClick={() => navigate("/")}
              className="rounded-lg p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)]"
              aria-label="Back to home page"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <ThemeButton />
          </div>

          <div className="mb-6 md:hidden">
            <div className="mb-3 flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-md bg-[var(--brand-600)] text-xs font-bold text-white">
                {BRANDING.abbreviation}
              </span>
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {BRANDING.shortName}
              </p>
            </div>
          </div>

          <h1 className="text-xl font-bold text-[var(--text-primary)] sm:text-2xl">Sign in</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Use the credentials issued by your faculty or registrar office.
          </p>

          <form onSubmit={handleSubmit(onSubmit, onInvalid)} noValidate className="mt-6 space-y-4">
            {errors.general && (
              <div
                role="alert"
                className="rounded-lg border border-[var(--danger-600)] bg-[var(--danger-50)] px-3 py-2 text-sm text-[var(--danger-600)]"
              >
                {errors.general.message}
              </div>
            )}

            <div>
              <label htmlFor="username" className="ui-label">
                Username or enrollment ID
              </label>
              <div className="relative">
                <UserRound
                  size={16}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-light)]"
                />
                <input
                  id="username"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck="false"
                  aria-invalid={errors.username ? "true" : undefined}
                  aria-describedby={errors.username ? "username-error" : undefined}
                  className="ui-input pl-9"
                  placeholder="e.g. 23BCA001"
                  {...register("username", {
                    required: "Please enter your username.",
                    minLength: { value: 3, message: "Username must be at least 3 characters." },
                  })}
                />
              </div>
              {errors.username && (
                <p id="username-error" className="ui-error-text" role="alert">
                  {errors.username.message}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-baseline justify-between">
                <label htmlFor="password" className="ui-label">
                  Password
                </label>
                <Link
                  to="/ForgotPassword"
                  className="ui-link mb-1.5 text-xs"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <LockKeyhole
                  size={16}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-light)]"
                />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  aria-invalid={errors.password ? "true" : undefined}
                  aria-describedby={errors.password ? "password-error" : undefined}
                  className="ui-input pl-9 pr-11"
                  placeholder="Enter your password"
                  {...register("password", {
                    required: "Please enter your password.",
                    minLength: { value: 6, message: "Password must be at least 6 characters." },
                  })}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((previous) => !previous)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {errors.password && (
                <p id="password-error" className="ui-error-text" role="alert">
                  {errors.password.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="ui-btn ui-btn-primary w-full"
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                  Signing in…
                </>
              ) : (
                "Sign in"
              )}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-[var(--text-muted)]">
            Trouble signing in? Contact your registrar office or{" "}
            <a href={`mailto:${BRANDING.supportEmail}`} className="ui-link">
              SIS support
            </a>
            .
          </p>
        </div>
      </div>
    </div>
  );
}

export default LoginPage;
