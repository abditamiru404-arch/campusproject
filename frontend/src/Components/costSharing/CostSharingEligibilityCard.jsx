import { CheckCircle2, Clock, PauseCircle, ShieldAlert, ShieldQuestion } from "lucide-react";
import { LoadingState } from "../../ui/common/States";
import { describeEligibility, semesterLabel } from "../../utils/costSharing";

/**
 * CostSharingEligibilityCard — "can this student register for this semester?"
 *
 * The answer is always the API's `GET /students/:id/eligibility` payload. This
 * component maps the backend's code (`COST_SHARING_MISSING`, `..._UNSIGNED`,
 * `..._PENDING`, `..._HOLD`, `..._APPROVED`) to a label, and shows the backend's
 * own explanatory sentence underneath so the reason is never paraphrased away.
 *
 * It is informative only: the enrollment endpoint re-checks clearance on the
 * server and refuses the request when it is not approved. Nothing here can grant
 * registration.
 */

const ICONS = {
  success: CheckCircle2,
  warning: Clock,
  danger: ShieldAlert,
  neutral: ShieldQuestion,
};

const CostSharingEligibilityCard = ({
  eligibility,
  period = null,
  loading = false,
  error = null,
  onRetry,
  actions = null,
  className = "",
}) => {
  if (loading) {
    return (
      <div className={`ui-card ui-card-pad ${className}`}>
        <LoadingState label="Checking cost-sharing clearance…" />
      </div>
    );
  }

  if (error) {
    return (
      <div className={`ui-card ui-card-pad ${className}`} role="alert">
        <p className="text-sm font-semibold text-[var(--text-primary)]">
          Cost-sharing eligibility could not be checked
        </p>
        <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">{error}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {onRetry && (
            <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" onClick={onRetry}>
              Try again
            </button>
          )}
          {actions}
        </div>
      </div>
    );
  }

  if (!eligibility) return null;

  const described = describeEligibility(eligibility);
  const Icon = ICONS[described.tone] || ShieldQuestion;
  const toneBadge = {
    success: "ui-badge-success",
    warning: "ui-badge-warning",
    danger: "ui-badge-danger",
    neutral: "ui-badge-neutral",
  }[described.tone];

  const periodLabel = eligibility.academic_year
    ? `${eligibility.academic_year} · ${semesterLabel(eligibility.semester)}`
    : period
      ? `${period.academic_year} · ${semesterLabel(period.semester)}`
      : null;

  return (
    <section className={`ui-card ui-card-pad ${className}`} aria-live="polite">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="ui-kpi-label">Cost-sharing clearance</p>
          <div className="mt-1 flex items-center gap-2">
            <Icon
              size={18}
              aria-hidden="true"
              className={
                described.tone === "success"
                  ? "text-[var(--success-600)]"
                  : described.tone === "danger"
                    ? "text-[var(--danger-600)]"
                    : "text-[var(--warning-600)]"
              }
            />
            <p className="text-base font-semibold text-[var(--text-primary)]">{described.title}</p>
          </div>
          {periodLabel && <p className="mt-0.5 text-xs text-[var(--text-muted)]">{periodLabel}</p>}
        </div>

        <span className={`ui-badge ${toneBadge}`}>
          {described.eligible ? "Registration eligible" : "Registration blocked"}
        </span>
      </div>

      {described.message && (
        <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
          {described.message}
        </p>
      )}

      <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
        Registration is validated by the server when you enroll; this notice only
        explains what the cost-sharing record currently says.
      </p>

      {actions && <div className="mt-3 flex flex-wrap gap-2">{actions}</div>}
    </section>
  );
};

export default CostSharingEligibilityCard;
