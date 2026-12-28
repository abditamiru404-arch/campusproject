import { LogOut } from "lucide-react";

/**
 * Logout control.
 *
 * Originally a <div onClick> — not focusable and invisible to keyboard and
 * screen-reader users. Now a real button with a visible focus ring.
 */
const SideBarLogoutButton = ({ onClick }) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--border-color)]
        px-3 py-2 text-sm font-medium text-[var(--text-secondary)] transition-colors
        hover:border-[var(--danger-600)] hover:bg-[var(--danger-50)] hover:text-[var(--danger-600)]"
    >
      <LogOut size={17} aria-hidden="true" />
      <span>Log out</span>
    </button>
  );
};

export default SideBarLogoutButton;
