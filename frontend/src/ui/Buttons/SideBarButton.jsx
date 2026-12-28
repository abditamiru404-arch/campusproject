import { NavLink, useLocation } from "react-router-dom";
import { useSidebar } from "../../context/SidebarContext";

/**
 * Sidebar link.
 *
 * Fixes over the original:
 *  • uses `aria-current` (via NavLink) so screen readers announce the active page
 *  • keeps the query-string aware matching used by the tabbed registrar /
 *    department-head dashboards
 *  • the active state no longer relies on colour alone (left accent bar added)
 */
const SideBarButton = ({ to, icon: Icon, label }) => {
  const { closeSidebarOnMobile } = useSidebar();
  const location = useLocation();
  const hasQuery = to.includes("?");

  const computeActive = (isActive) => {
    if (hasQuery) {
      return `${location.pathname}${location.search}` === to;
    }
    if (to.endsWith("/registrar/dashboard")) {
      return location.pathname === "/registrar/dashboard" && !location.search;
    }
    return isActive;
  };

  return (
    <NavLink
      to={to}
      onClick={closeSidebarOnMobile}
      end={to.endsWith("/Dashboard") || to.endsWith("/dashboard")}
      title={label}
      className={({ isActive }) => {
        const active = computeActive(isActive);
        return [
          "group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium",
          "transition-colors duration-150",
          active
            ? "bg-[var(--brand-600)] text-white shadow-sm"
            : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]",
        ].join(" ");
      }}
    >
      {({ isActive }) => {
        const active = computeActive(isActive);
        return (
          <>
            {active && (
              <span
                aria-hidden="true"
                className="absolute inset-y-1 left-0 w-0.5 rounded-full bg-white/70"
              />
            )}
            <span className="shrink-0" aria-hidden="true">
              {Icon && <Icon size={17} />}
            </span>
            <span className="truncate">{label}</span>
          </>
        );
      }}
    </NavLink>
  );
};

export default SideBarButton;
