import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

const ToastContext = createContext(null);

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used inside <ToastProvider>");
  }
  return context;
};

const ICONS = {
  success: CheckCircle2,
  error: AlertTriangle,
  info: Info,
};

const STYLES = {
  success: "border-[var(--success-600)] text-[var(--success-600)]",
  error: "border-[var(--danger-600)] text-[var(--danger-600)]",
  info: "border-[var(--info-600)] text-[var(--info-600)]",
};

/**
 * Toast notifications.
 *
 * Fixes: the previous implementation was a bare coloured div with no ARIA live
 * region (screen readers never announced it), no dismiss affordance, leaked its
 * timeout on unmount, and errors disappeared after the same 3s as successes.
 */
export const ToastProvider = ({ children }) => {
  const [toast, setToast] = useState(null);
  const timerRef = useRef(null);

  const clearTimer = () => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const dismiss = useCallback(() => {
    clearTimer();
    setToast(null);
  }, []);

  const showToast = useCallback((message, type = "success") => {
    clearTimer();
    setToast({ message, type: STYLES[type] ? type : "success", id: Date.now() });
    // Errors stay longer — users need time to read what failed.
    timerRef.current = window.setTimeout(
      () => setToast(null),
      type === "error" ? 6000 : 3500,
    );
  }, []);

  useEffect(() => clearTimer, []);

  const Icon = toast ? ICONS[toast.type] || Info : Info;

  return (
    <ToastContext.Provider value={{ showToast, dismiss }}>
      {children}

      {/* Always-mounted live region so assistive tech announces updates */}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="pointer-events-none fixed inset-x-3 top-3 z-[60] flex justify-center sm:inset-x-auto sm:right-4 sm:justify-end"
      >
        {toast && (
          <div
            key={toast.id}
            role={toast.type === "error" ? "alert" : "status"}
            className={`pointer-events-auto flex w-full max-w-sm items-start gap-2 rounded-lg border bg-[var(--surface-raised)]
              px-4 py-3 text-sm shadow-lg ${STYLES[toast.type]}`}
          >
            <Icon size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
            <p className="min-w-0 flex-1 text-[var(--text-primary)]">{toast.message}</p>
            <button
              type="button"
              onClick={dismiss}
              className="shrink-0 rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
              aria-label="Dismiss notification"
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
};
