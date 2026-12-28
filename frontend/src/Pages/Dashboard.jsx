import { useEffect, useState } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import NavbarDashboard from "../Components/NavbarDashboard";
import SideBarDashboard from "../Components/SideBarDashboard";
import MainPanelDashboard from "../Components/MainPanelDashboard";
import ConfirmDialog from "../Components/ConfirmDialog";
import api from "../api/axios.js";
import { getUser, getUserRole, logout as clearSession } from "../utils/auth";
import { normalizeRole, ROLES } from "../utils/roles";
import { getApiErrorMessage } from "../utils/apiError";

/**
 * Panel shell shared by the Admin, Faculty, Student, Registrar and
 * Department-Head areas.
 *
 * Audit fixes:
 *  • role is derived from the authenticated session first and refined by
 *    `/api/dashboard` afterwards. Previously the sidebar role came *only* from
 *    that endpoint, which returns 400 for registrar / department-head accounts —
 *    those users got a completely empty sidebar.
 *  • the profile payload failure no longer blanks the panel; it degrades to the
 *    stored session values and surfaces a non-blocking notice.
 *  • skip-link + landmark ids for keyboard users.
 *  • logout uses the shared ConfirmDialog instead of a bespoke copy.
 *  • removed the unused `react-hook-form` import and console logging of the
 *    dashboard payload (which printed student/faculty records to the console).
 */
const Dashboard = () => {
  const navigate = useNavigate();
  const storedUser = getUser();

  const [dashboardData, setDashboardData] = useState(null);
  const [profileWarning, setProfileWarning] = useState("");
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [role, setRole] = useState(() => normalizeRole(getUserRole()));

  useEffect(() => {
    let cancelled = false;

    const fetchDashboard = async () => {
      try {
        const res = await api.get("/api/dashboard");
        if (cancelled) return;
        setDashboardData(res.data);
        const nextRole = normalizeRole(res.data?.role);
        if (nextRole && nextRole !== ROLES.DEPARTMENT_HEAD) {
          setRole(nextRole);
        }
        setProfileWarning("");
      } catch (err) {
        if (cancelled) return;
        // 400 = this account type has no `/api/dashboard` profile payload
        // (registrars, department heads). That is expected: keep the panel
        // usable and explain the degraded state instead of dumping the user
        // into an empty layout.
        if (err?.response?.status === 400 || err?.response?.status === 404) {
          setProfileWarning(
            "Some profile details could not be loaded for this account type. Your navigation and records remain available.",
          );
        } else {
          setProfileWarning(getApiErrorMessage(err, "Profile details could not be loaded."));
        }
      }
    };

    fetchDashboard();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await api.post("/api/auth/logout");
    } catch {
      // Logging out is a local concern: ignore network/401 errors and clear.
    } finally {
      clearSession();
      localStorage.removeItem("userData");
      setLoggingOut(false);
      setShowLogoutModal(false);
      navigate("/LoginPage", { replace: true });
    }
  };

  const displayRole = role || normalizeRole(getUserRole());
  const userName =
    dashboardData?.data?.name || dashboardData?.data?.full_name || storedUser?.name;

  return (
    <>
      <a href="#main-content" className="skip-to-content">
        Skip to main content
      </a>

      <div
        className={[
          "flex h-screen flex-col bg-[var(--bg-secondary)]",
          showLogoutModal ? "pointer-events-none blur-sm" : "",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <NavbarDashboard userRole={displayRole} userName={userName} />

        <div className="flex flex-1 overflow-hidden">
          <SideBarDashboard
            onLogoutClick={() => setShowLogoutModal(true)}
            role={displayRole}
          />

          <main id="main-content" className="h-full flex-1 overflow-hidden" tabIndex={-1}>
            <MainPanelDashboard>
              {profileWarning && (
                <div
                  role="status"
                  className="mb-3 rounded-lg border border-[var(--border-color)] bg-[var(--surface-raised)]
                    px-3 py-2 text-xs text-[var(--text-muted)]"
                >
                  {profileWarning}
                </div>
              )}
              <Outlet
                context={{
                  username: userName,
                  role: displayRole,
                  data: dashboardData?.data,
                }}
              />
            </MainPanelDashboard>
          </main>
        </div>
      </div>

      <ConfirmDialog
        isOpen={showLogoutModal}
        title="Confirm logout"
        message="Are you sure you want to end your current session?"
        confirmLabel={loggingOut ? "Signing out…" : "Yes, log out"}
        onConfirm={handleLogout}
        onCancel={() => setShowLogoutModal(false)}
      />
    </>
  );
};

export default Dashboard;
