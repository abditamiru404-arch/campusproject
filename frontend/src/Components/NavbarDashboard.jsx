import { Bell, CircleUserRound, Menu, X } from "lucide-react";
import ThemeButton from "../ui/Buttons/ThemeButton";
import { useSidebar } from "../context/SidebarContext";
import { Link, useLocation } from "react-router-dom";
import { getUser, getUserRole } from "../utils/auth";
import { BRANDING } from "../config/branding";
import {
  getDashboardPath,
  getProfilePath,
  getRoleLabel,
  normalizeRole,
} from "../utils/roles";

/**
 * Top bar.
 *
 * Keeps the existing layout but derives every route from `utils/roles` instead
 * of repeating the role ternaries (which is why department-head / registrar
 * profile links were wrong). Adds `aria-hidden` to decorative icons and a
 * real label for the sidebar toggle.
 */
const NavbarDashboard = ({ userRole, userName }) => {
  const { sidebarOpen, toggleSidebar } = useSidebar();
  const location = useLocation();

  const stored = getUser();
  const role = normalizeRole(userRole) || normalizeRole(getUserRole());
  const roleLabel = getRoleLabel(role);

  const dashboardPath = getDashboardPath(role);
  const profileRoute = getProfilePath(role);
  const notificationRoute = `${dashboardPath}/notifications`;

  const scopeBadge = (() => {
    if (role === "central_registrar") return "Central Registrar";
    if (role === "college_registrar" || role === "registrar") {
      return stored?.college_name || stored?.college_id || "College Registrar";
    }
    if (role === "department_head") {
      return `Dept Head · ${stored?.department_name || stored?.head_department_id || "Department"}`;
    }
    if (role === "admin") return "University Admin";
    return roleLabel;
  })();

  // Current section name, used as a lightweight page context indicator
  const currentSection =
    location.pathname.split("/").filter(Boolean).slice(-1)[0]?.replace(/([a-z])([A-Z])/g, "$1 $2") ||
    "Dashboard";

  return (
    <header
      className="flex w-full items-center justify-between gap-2 border-b border-[var(--border-color)]
        bg-[var(--navbar-bg)] px-2.5 py-2 sm:px-4"
    >
      {/* LEFT SECTION */}
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
        <button
          type="button"
          className="shrink-0 rounded-lg p-1.5 transition-colors hover:bg-[var(--bg-hover)] sm:p-2"
          onClick={toggleSidebar}
          aria-label={sidebarOpen ? "Collapse navigation" : "Expand navigation"}
          aria-expanded={sidebarOpen}
          aria-controls="app-sidebar"
        >
          {sidebarOpen ? (
            <X className="h-5 w-5 text-[var(--text-primary)]" aria-hidden="true" />
          ) : (
            <Menu className="h-5 w-5 text-[var(--text-primary)]" aria-hidden="true" />
          )}
        </button>

        <Link
          to={dashboardPath}
          className="flex min-w-0 items-center gap-2 transition-opacity hover:opacity-85"
        >
          <span
            aria-hidden="true"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[var(--brand-600)] text-[11px] font-bold text-white"
          >
            {BRANDING.abbreviation}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-xs font-semibold text-[var(--text-primary)] sm:text-sm">
              <span className="sm:hidden">{BRANDING.shortName}</span>
              <span className="hidden sm:inline">
                {BRANDING.shortName} — {roleLabel}
              </span>
            </span>
            <span className="hidden truncate text-[11px] text-[var(--text-muted)] md:block">
              {currentSection}
            </span>
          </span>
          {scopeBadge && (
            <span className="ui-badge ui-badge-info hidden shrink-0 lg:inline-flex">
              {scopeBadge}
            </span>
          )}
        </Link>
      </div>

      {/* RIGHT SECTION */}
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <Link
          to={notificationRoute}
          className="shrink-0 rounded-lg p-1.5 transition-colors hover:bg-[var(--bg-hover)] sm:p-2"
          aria-label="Notifications"
          title="Notifications"
        >
          <Bell className="h-4 w-4 text-[var(--text-primary)] sm:h-5 sm:w-5" aria-hidden="true" />
        </Link>

        <div className="shrink-0">
          <ThemeButton />
        </div>

        <Link
          to={profileRoute}
          className="flex shrink-0 items-center gap-2 rounded-md border-l border-[var(--border-color)] py-1 pl-2 pr-1
            transition-colors hover:bg-[var(--bg-hover)] sm:gap-3 sm:pl-3"
          title="My profile"
        >
          <span className="hidden min-w-0 text-right sm:block">
            <span className="block max-w-[150px] truncate text-[13px] font-medium leading-tight text-[var(--text-primary)]">
              {userName || stored?.name || "User"}
            </span>
            <span className="block text-[11px] leading-tight text-[var(--text-muted)]">
              {roleLabel}
            </span>
          </span>
          <CircleUserRound
            className="h-5 w-5 shrink-0 text-[var(--text-primary)] sm:h-6 sm:w-6"
            aria-hidden="true"
          />
          <span className="sr-only">Open my profile</span>
        </Link>
      </div>
    </header>
  );
};

export default NavbarDashboard;
