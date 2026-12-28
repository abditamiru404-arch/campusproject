import { AlertCircle, CheckCircle2, Inbox, Loader2, Lock } from "lucide-react";

export const ViewStateBanner = ({
  loading = false,
  error = "",
  onRetry = null,
  empty = false,
  emptyMessage = "No records found for the selected academic scope.",
  success = "",
  readOnlyBanner = "",
}) => {
  return (
    <div className="space-y-3">
      {readOnlyBanner && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2">
          <Lock size={15} className="shrink-0" />
          <span>{readOnlyBanner}</span>
        </div>
      )}

      {success && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2"
        >
          <CheckCircle2 size={15} className="shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            <AlertCircle size={16} className="shrink-0" />
            {error}
          </span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="px-3 py-1 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {loading && (
        <div className="p-8 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] text-center text-sm text-[var(--text-muted)] flex items-center justify-center gap-2">
          <Loader2 size={16} className="animate-spin" />
          <span>Loading academic records...</span>
        </div>
      )}

      {!loading && !error && empty && (
        <div className="p-8 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] text-center text-sm text-[var(--text-muted)] flex flex-col items-center gap-2">
          <Inbox size={22} className="opacity-60" />
          <span>{emptyMessage}</span>
        </div>
      )}
    </div>
  );
};

export default ViewStateBanner;
