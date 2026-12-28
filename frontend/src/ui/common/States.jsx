import {
  AlertTriangle,
  Inbox,
  Loader2,
  SearchX,
  ShieldAlert,
  WifiOff,
} from "lucide-react";

/**
 * Standard asynchronous UI states.
 *
 * Every data-driven page should be able to render exactly one of:
 * loading / error / empty, and these three components keep that consistent
 * without each page inventing its own markup, colours and copy.
 */

/** Spinner + label. Use `variant="skeleton"` for table/list placeholders. */
export const LoadingState = ({
  label = "Loading…",
  variant = "spinner",
  rows = 4,
  className = "",
}) => {
  if (variant === "skeleton") {
    return (
      <div className={`space-y-2 p-4 ${className}`} role="status" aria-live="polite">
        <span className="sr-only">{label}</span>
        {Array.from({ length: rows }).map((_, index) => (
          <div key={index} className="ui-skeleton h-9 w-full" aria-hidden="true" />
        ))}
      </div>
    );
  }

  return (
    <div
      className={`flex flex-col items-center justify-center gap-3 p-8 text-sm text-[var(--text-muted)] ${className}`}
      role="status"
      aria-live="polite"
    >
      <Loader2 className="animate-spin" size={22} aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
};

/**
 * Empty state. Always explains *why* it is empty and what to do next —
 * never a bare "No data".
 */
export const EmptyState = ({
  title = "Nothing to show yet",
  description,
  action = null,
  icon: Icon = Inbox,
  variant = "empty",
  className = "",
}) => {
  const ResolvedIcon = variant === "search" ? SearchX : Icon;
  return (
    <div className={`ui-empty ${className}`} role="status">
      <ResolvedIcon size={28} aria-hidden="true" className="text-[var(--text-light)]" />
      <p className="text-sm font-semibold text-[var(--text-primary)]">{title}</p>
      {description && <p className="max-w-prose text-xs leading-relaxed">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
};

/**
 * Error state with an explicit retry affordance. `unauthorized` and `offline`
 * variants cover the two failure modes users hit most often.
 */
export const ErrorState = ({
  title,
  message,
  onRetry,
  variant = "error",
  action = null,
  className = "",
}) => {
  const config = {
    error: { Icon: AlertTriangle, defaultTitle: "Something went wrong" },
    unauthorized: {
      Icon: ShieldAlert,
      defaultTitle: "You do not have access to this information",
    },
    offline: { Icon: WifiOff, defaultTitle: "Cannot reach the server" },
  }[variant] || { Icon: AlertTriangle, defaultTitle: "Something went wrong" };

  const { Icon, defaultTitle } = config;

  return (
    <div
      className={`flex flex-col items-center gap-3 p-8 text-center ${className}`}
      role="alert"
    >
      <Icon size={26} aria-hidden="true" className="text-[var(--danger-600)]" />
      <p className="text-sm font-semibold text-[var(--text-primary)]">
        {title || defaultTitle}
      </p>
      {message && (
        <p className="max-w-prose text-xs leading-relaxed text-[var(--text-muted)]">
          {message}
        </p>
      )}
      <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
        {onRetry && (
          <button type="button" onClick={onRetry} className="ui-btn ui-btn-secondary ui-btn-sm">
            Try again
          </button>
        )}
        {action}
      </div>
    </div>
  );
};

/** Non-blocking inline notice (banners, hints, scope explanations). */
export const InlineNotice = ({ tone = "info", title, children, className = "" }) => {
  const toneClass = {
    info: "ui-badge-info",
    success: "ui-badge-success",
    warning: "ui-badge-warning",
    danger: "ui-badge-danger",
  }[tone] || "ui-badge-info";

  return (
    <div
      className={`rounded-lg border border-[var(--border-color)] bg-[var(--surface-raised)] p-3 text-xs leading-relaxed text-[var(--text-secondary)] ${className}`}
    >
      <div className="flex items-start gap-2">
        <span className={`ui-badge ${toneClass} shrink-0`}>{tone === "danger" ? "!" : "i"}</span>
        <div className="min-w-0">
          {title && <p className="font-semibold text-[var(--text-primary)]">{title}</p>}
          <div>{children}</div>
        </div>
      </div>
    </div>
  );
};

export default LoadingState;
