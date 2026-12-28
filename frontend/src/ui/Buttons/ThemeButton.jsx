import { Moon, Sun } from "lucide-react";
import { useTheme } from "../../context/ThemeContext";

export default function ThemeButton() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      aria-pressed={isDark}
      title={isDark ? "Light theme" : "Dark theme"}
      className="rounded-lg p-1.5 transition-colors hover:bg-[var(--bg-hover)] sm:p-2"
    >
      {isDark ? (
        <Sun className="h-4 w-4 text-[var(--text-primary)] sm:h-5 sm:w-5" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4 text-[var(--text-primary)] sm:h-5 sm:w-5" aria-hidden="true" />
      )}
    </button>
  );
}
