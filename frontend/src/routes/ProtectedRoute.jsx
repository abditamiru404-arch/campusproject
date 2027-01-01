import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import api from "../api/axios";
import { getUser, logout, saveUser } from "../utils/auth";
import { roleMatches, normalizeRole } from "../utils/roles";

/**
 * UI guard only; the API remains the authorization authority. A cached role is
 * never treated as proof of a session: protected children render only after
 * /api/auth/me returns a fresh role.
 */
const ProtectedRoute = ({ children, allowedRole }) => {
  const location = useLocation();
  const [status, setStatus] = useState("checking");
  const [bounceReason, setBounceReason] = useState("");
  const [verifiedRole, setVerifiedRole] = useState(null);

  useEffect(() => {
    let isMounted = true;

    const verifySession = async () => {
      setStatus("checking");
      try {
        const res = await api.get("/api/auth/me");
        if (!isMounted) return;

        const freshUser = res.data || {};
        const nextRole = normalizeRole(freshUser.role);
        if (!nextRole) {
          logout();
          setBounceReason("expired");
          setStatus("unauthenticated");
          return;
        }

        saveUser({ ...(getUser() || {}), ...freshUser });
        setVerifiedRole(nextRole);
        setStatus(allowedRole && !roleMatches(nextRole, allowedRole) ? "unauthorized" : "authorized");
      } catch (error) {
        if (!isMounted) return;
        logout();
        setBounceReason(error?.response?.status === 401 ? "expired" : "unreachable");
        setStatus("unauthenticated");
      }
    };

    verifySession();
    return () => {
      isMounted = false;
    };
    // Re-verify when the destination or its role requirement changes.
  }, [allowedRole, location.pathname, location.search]);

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
        state={{
          from: `${location.pathname}${location.search}`,
          reason: bounceReason || undefined,
        }}
      />
    );
  }

  if (status === "unauthorized") {
    return <Navigate to="/unauthorized" replace />;
  }

  // Defense in depth if the allowed role changes during a navigation.
  if (allowedRole && verifiedRole && !roleMatches(verifiedRole, allowedRole)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return children;
};

export default ProtectedRoute;
