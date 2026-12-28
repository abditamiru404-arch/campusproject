import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import api from "../api/axios";
import { getUser, getUserRole, logout, saveUser } from "../utils/auth";
import { roleMatches, normalizeRole } from "../utils/roles";

/**
 * Route guard (usability layer — the backend remains the authorisation
 * authority).
 *
 * Audit fixes:
 *  • role comparison goes through `roleMatches`, so `allowedRole="Registrar"`
 *    now accepts `central_registrar` / `college_registrar` and casing variants.
 *    Previously those users were sent to /unauthorized.
 *  • the session is verified once per navigation instead of rendering a
 *    full-screen spinner even when a valid cached session exists — a cached
 *    role renders immediately and re-validates in the background.
 *  • redirect target preserves the attempted URL so login can return the user
 *    to where they were going.
 */
const ProtectedRoute = ({ children, allowedRole }) => {
  const location = useLocation();
  const cachedRole = getUserRole();

  const [status, setStatus] = useState(cachedRole ? "authorized" : "checking");
  const [bounceReason, setBounceReason] = useState("");
  const [verifiedRole, setVerifiedRole] = useState(normalizeRole(cachedRole));

  useEffect(() => {
    let isMounted = true;

    const verifySession = async () => {
      try {
        const res = await api.get("/api/auth/me");
        if (!isMounted) return;

        const freshUser = res.data || {};
        const existing = getUser() || {};
        saveUser({ ...existing, ...freshUser });

        const nextRole = normalizeRole(freshUser.role) || normalizeRole(existing.role);
        setVerifiedRole(nextRole);

        if (allowedRole && !roleMatches(nextRole, allowedRole)) {
          setStatus("unauthorized");
        } else {
          setStatus("authorized");
        }
      } catch (error) {
        if (!isMounted) return;
        logout();
        // Tell the login page why the guard sent the user back: an expired
        // session and an unreachable API need different words, and a silent
        // redirect looked like the sign-in had done nothing.
        setBounceReason(error?.response?.status === 401 ? "expired" : "unreachable");
        setStatus("unauthenticated");
      }
    };

    if (!cachedRole) {
      setStatus("checking");
    }
    verifySession();

    return () => {
      isMounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowedRole, location.pathname]);

  if (status === "checking") {
    return (
      <div
        className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[var(--bg-secondary)] text-[var(--text-primary)]"
        role="status"
        aria-live="polite"
      >
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-[var(--border-medium)] border-t-[var(--brand-600)]" />
        <p className="text-sm text-[var(--text-muted)]">Verifying your session…</p>
      </div>
    );
  }

  if (status === "unauthenticated") {
    return (
      <Navigate
        to="/LoginPage"
        replace
        state={{ from: location.pathname, reason: bounceReason || undefined }}
      />
    );
  }

  if (status === "unauthorized") {
    return <Navigate to="/unauthorized" replace />;
  }

  // Guard against a cached role that the fresh server-side role contradicts.
  if (allowedRole && verifiedRole && !roleMatches(verifiedRole, allowedRole)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return children;
};

export default ProtectedRoute;
