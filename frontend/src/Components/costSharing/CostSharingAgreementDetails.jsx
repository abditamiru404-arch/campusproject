import CostSharingStatusBadge from "./CostSharingStatusBadge";
import {
  beneficiaryStatusLabel,
  formatMoney,
  semesterLabel,
  serviceTypeLabel,
} from "../../utils/costSharing";

const formatDateTime = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
};

const Row = ({ label, children, mono = false }) => (
  <div className="flex flex-col gap-0.5 border-b border-[var(--border-color)] py-2 last:border-b-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
    <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
      {label}
    </dt>
    <dd
      className={[
        "min-w-0 text-sm text-[var(--text-primary)] sm:text-right",
        mono ? "font-mono text-xs" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {children ?? "—"}
    </dd>
  </div>
);

/**
 * CostSharingAgreementDetails — read-only view of one agreement.
 *
 * Signing status and clearance status are rendered as two separate badges,
 * because "signed" describes the student's agreement and "clearance" describes
 * the institution's approval of it. Amounts are shown exactly as returned.
 */
const CostSharingAgreementDetails = ({ agreement, actions = null }) => {
  if (!agreement) return null;

  const studentName = agreement.student?.name || agreement.Student?.name || "—";

  return (
    <div className="space-y-4">
      <section className="ui-card ui-card-pad">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="ui-card-title">Agreement {agreement.agreement_id}</h2>
            <p className="text-xs text-[var(--text-muted)]">
              {studentName} · <span className="font-mono">{agreement.student_id}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <CostSharingStatusBadge kind="signing" value={agreement.agreement_signed} />
            <CostSharingStatusBadge kind="clearance" value={agreement.clearance_status} />
          </div>
        </div>

        {actions && <div className="flex flex-wrap gap-2 border-t border-[var(--border-color)] pt-3">{actions}</div>}
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="ui-card ui-card-pad">
          <h3 className="ui-section-title">Student and period</h3>
          <dl>
            <Row label="Student name">{studentName}</Row>
            <Row label="Student ID" mono>
              {agreement.student_id}
            </Row>
            <Row label="Department" mono>
              {agreement.student?.department_id}
            </Row>
            <Row label="Academic year">{agreement.academic_year}</Row>
            <Row label="Semester">{semesterLabel(agreement.semester)}</Row>
            <Row label="Beneficiary status">{beneficiaryStatusLabel(agreement.beneficiary_status)}</Row>
          </dl>
        </section>

        <section className="ui-card ui-card-pad">
          <h3 className="ui-section-title">Obligation</h3>
          <dl>
            <Row label="Tuition cost">
              <span className="tabular-nums">{formatMoney(agreement.tuition_cost)}</span>
            </Row>
            <Row label="Food cost">
              <span className="tabular-nums">{formatMoney(agreement.food_cost)}</span>
            </Row>
            <Row label="Dormitory cost">
              <span className="tabular-nums">{formatMoney(agreement.dormitory_cost)}</span>
            </Row>
            <Row label="Total obligation">
              <span className="font-semibold tabular-nums">{formatMoney(agreement.total_obligation)}</span>
            </Row>
            <Row label="Food service">{serviceTypeLabel(agreement.food_service_type)}</Row>
            <Row label="Dormitory service">{serviceTypeLabel(agreement.dormitory_service_type)}</Row>
          </dl>
          <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
            Total obligation is the agreed cost-sharing amount for this semester.
            No payment or settlement data is recorded in this module, so no paid
            amount or balance is shown.
          </p>
        </section>

        <section className="ui-card ui-card-pad">
          <h3 className="ui-section-title">Signing and clearance</h3>
          <dl>
            <Row label="Agreement signed">
              <CostSharingStatusBadge kind="signing" value={agreement.agreement_signed} />
            </Row>
            <Row label="Signed at">{formatDateTime(agreement.signed_at)}</Row>
            <Row label="Signed by (user ID)" mono>
              {agreement.signed_by ?? "—"}
            </Row>
            <Row label="Clearance status">
              <CostSharingStatusBadge kind="clearance" value={agreement.clearance_status} />
            </Row>
            <Row label="Cleared at">{formatDateTime(agreement.cleared_at)}</Row>
            <Row label="Cleared by (user ID)" mono>
              {agreement.cleared_by ?? "—"}
            </Row>
          </dl>
        </section>

        <section className="ui-card ui-card-pad">
          <h3 className="ui-section-title">Record</h3>
          <dl>
            <Row label="Created at">{formatDateTime(agreement.createdAt)}</Row>
            <Row label="Last updated">{formatDateTime(agreement.updatedAt)}</Row>
            <Row label="Created by (user ID)" mono>
              {agreement.created_by ?? "—"}
            </Row>
            <Row label="Updated by (user ID)" mono>
              {agreement.updated_by ?? "—"}
            </Row>
            <Row label="Administrative remarks">
              <span className="ui-wrap-anywhere whitespace-pre-line">{agreement.remarks || "—"}</span>
            </Row>
          </dl>
        </section>
      </div>
    </div>
  );
};

export default CostSharingAgreementDetails;
