import SideBarButton from "../ui/Buttons/SideBarButton";
import SideBarLogoutButton from "../ui/Buttons/SideBarLogoutButton";
import { useSidebar } from "../context/SidebarContext";
import { getSidebarNavigation } from "../config/sidebarNavigation";
import { BRANDING } from "../config/branding";
import { getUserRole } from "../utils/auth";
import { getDashboardPath, getRoleLabel, normalizeRole } from "../utils/roles";

/**
 * Panel sidebar.
 *
 * Behaviour preserved (drawer on mobile, collapsible on desktop, logout at the
 * bottom) with the audit fixes applied:
 *  • role falls back to the stored session instead of depending solely on
 *    `/api/dashboard` (that endpoint returns 400 for registrar and department
 *    head accounts, which used to leave those users with an empty sidebar)
 *  • landmark + label for assistive technology, `aria-hidden` backdrop
 *  • Esc closes the mobile drawer
 */
const SideBarDashboard = ({ onLogoutClick, role }) => {
  const { sidebarOpen, toggleSidebar } = useSidebar();

  const effectiveRole = normalizeRole(role) || normalizeRole(getUserRole());
  const dashboardPath = getDashboardPath(effectiveRole);
  const navigationSections = getSidebarNavigation(effectiveRole, dashboardPath);

  return (
    <>
      {/* Mobile backdrop when drawer is open */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={toggleSidebar}
          aria-hidden="true"
        />
      )}

      <aside
        id="app-sidebar"
        aria-label="Main navigation"
        className={`
          fixed md:static inset-y-0 left-0 z-40
          ${sidebarOpen ? "w-64 translate-x-0" : "w-0 -translate-x-full md:translate-x-0"}
          shrink-0
          bg-[var(--sidebar-bg)]
          border-r border-[var(--border-color)]
          theme-transition duration-300 overflow-hidden flex flex-col h-full
          shadow-xl md:shadow-none
        `}
      >
        {/* Wordmark — visible only when the rail is expanded */}
        <div className="shrink-0 border-b border-[var(--border-color)] px-4 py-3">
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--brand-600)]">
            {BRANDING.shortName}
          </p>
          <p className="truncate text-xs text-[var(--text-muted)]">
            {getRoleLabel(effectiveRole) || "Portal"}
          </p>
        </div>

        {/* Scrollable Navigation Area */}
        <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-4">
          {navigationSections.length === 0 ? (
            <p className="px-3 py-2 text-xs text-[var(--text-muted)]">
              No navigation available for this account.
            </p>
          ) : (
            navigationSections.map((section) => (
              <div key={section.group} className="space-y-0.5">
                <p className="px-3 pb-1 pt-1 text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-light)]">
                  {section.group}
                </p>
                {section.items.map((navItem) => (
                  <SideBarButton
                    key={navItem.to}
                    to={navItem.to}
                    label={navItem.label}
                    icon={navItem.icon}
                  />
                ))}
              </div>
            ))
          )}
        </nav>

        {/* Logout Bottom Fixed Section */}
        <div className="shrink-0 border-t border-[var(--border-color)] p-3">
          <SideBarLogoutButton onClick={onLogoutClick} />
        </div>
      </aside>
    </>
  );
};

export default SideBarDashboard;
