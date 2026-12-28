import { useMemo } from "react";
import { Link } from "react-router-dom";
import { ClipboardList, FileCheck2, FilePlus2, PauseCircle, ShieldCheck } from "lucide-react";
import DashboardChildPageTemplate from "../../ui/Templates/DashboardChildPageTemplate";
import CostSharingSummaryCards from "../../Components/costSharing/CostSharingSummaryCards";
import CostSharingStatusBadge from "../../Components/costSharing/CostSharingStatusBadge";
import DataTable from "../../ui/common/DataTable";
import { InlineNotice } from "../../ui/common/States";
import { useAsyncData } from "../../hooks/useAsyncData";
import { listAgreements } from "../../api/costSharing";
import { deriveAgreementStats, formatMoney, semesterLabel } from "../../utils/costSharing";
import { getApiErrorMessage } from "../../utils/apiError";

/**
 * Cost-sharing overview for Registrars, Admins and Finance Officers.
 *
 * Data source: `GET /api/cost-sharing/agreements` (the only aggregate the backend
 * exposes). Every figure below is counted from those records on the client —
 * nothing is estimated, and there is deliberately **no** paid/outstanding amount,
 * because the module records obligations only.
 */
const CostSharingDashboard = () => {
  const { data, loading, error, reload } = useAsyncData(() => listAgreements(), []);

  const agreements = useMemo(() => data?.data || [], [data]);
  const stats = useMemo(() => deriveAgreementStats(agreements), [agreements]);

  const cards = [
    {
      label: "Total agreements",
      value: loading ? "…" : stats.total,
      hint: "All recorded academic periods",
      icon: ClipboardList,
    },
    {
      label: "Awaiting signature",
      value: loading ? "…" : stats.unsigned,
      hint: "Students cannot register until signed",
      icon: FilePlus2,
    },
    {
      label: "Signed",
      value: loading ? "…" : stats.signed,
      hint: "Agreement signed by the student",
      icon: FileCheck2,
    },
    {
      label: "Clearance pending",
      value: loading ? "…" : stats.pendingClearance,
      hint: "Signed, waiting for approval",
      icon: ShieldCheck,
    },
    {
      label: "Approved",
      value: loading ? "…" : stats.approved,
      hint: "Cleared for registration",
      icon: ShieldCheck,
    },
    {
      label: "On hold",
      value: loading ? "…" : stats.hold,
      hint: "Blocked until the hold is lifted",
      icon: PauseCircle,
    },
  ];

  return (
    <DashboardChildPageTemplate
      title="Cost-sharing overview"
      description="Agreement status across academic periods, and the students whose agreements still block registration."
      width="max-w-6xl"
      showBackButton={false}
      actions={
        <>
          <button type="button" className="ui-btn ui-btn-secondary" onClick={reload} disabled={loading}>
            Refresh
          </button>
          <Link to="../CostSharingAgreements/new" className="ui-btn ui-btn-primary">
            <FilePlus2 size={15} aria-hidden="true" /> New agreement
          </Link>
        </>
      }
    >
      <InlineNotice tone="info" title="Where these figures come from" className="mb-4">
        Counts are derived from the agreement records returned by the cost-sharing
        API. The module stores agreed obligations only — it holds no payment or
        settlement data, so no paid amount, outstanding balance or debt figure is
        shown.
      </InlineNotice>

      <CostSharingSummaryCards items={cards} columns={3} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="ui-card-title">Agreements by academic period</h2>
            <span className="text-xs text-[var(--text-muted)]">
              {loading ? "" : `${stats.periods.length} period(s)`}
            </span>
          </div>

          <DataTable
            caption="Agreements grouped by academic year and semester"
            loading={loading}
            error={error ? getApiErrorMessage(error) : null}
            onRetry={reload}
            rows={stats.periods}
            rowKey={(row) => `${row.academic_year}-${row.semester}`}
            columns={[
              {
                key: "period",
                header: "Academic period",
                render: (row) => (
                  <div>
                    <p className="text-[var(--text-primary)]">{row.academic_year}</p>
                    <p className="text-xs text-[var(--text-muted)]">{semesterLabel(row.semester)}</p>
                  </div>
                ),
              },
              { key: "count", header: "Agreements", align: "right" },
              { key: "approved", header: "Approved", align: "right" },
              { key: "hold", header: "On hold", align: "right" },
              {
                key: "total_obligation",
                header: "Total obligation",
                align: "right",
                render: (row) => (
                  <span className="tabular-nums">{formatMoney(row.total_obligation)}</span>
                ),
              },
            ]}
            emptyTitle="No agreements recorded yet"
            emptyDescription="Create the first agreement for an academic period to start tracking signing and clearance."
            emptyAction={
              <Link to="../CostSharingAgreements/new" className="ui-btn ui-btn-primary ui-btn-sm">
                Create agreement
              </Link>
            }
          />
        </section>

        <section>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="ui-card-title">Students requiring completion</h2>
            <Link to="../CostSharingClearance" className="ui-link text-xs">
              Open clearance queue
            </Link>
          </div>

          <DataTable
            caption="Students whose agreement is not signed yet"
            loading={loading}
            error={error ? getApiErrorMessage(error) : null}
            onRetry={reload}
            rows={stats.awaitingSignature.slice(0, 10)}
            rowKey={(row, index) => row.agreement_id || index}
            columns={[
              {
                key: "student",
                header: "Student",
                render: (row) => (
                  <div className="min-w-0">
                    <p className="truncate text-[var(--text-primary)]">
                      {row.student?.name || row.student_id}
                    </p>
                    <p className="font-mono text-xs text-[var(--text-muted)]">{row.student_id}</p>
                  </div>
                ),
              },
              {
                key: "period",
                header: "Period",
                render: (row) => `${row.academic_year} · ${semesterLabel(row.semester)}`,
              },
              {
                key: "signing",
                header: "Signing",
                render: (row) => <CostSharingStatusBadge kind="signing" value={row.agreement_signed} />,
              },
              {
                key: "actions",
                header: "",
                className: "whitespace-nowrap",
                render: (row) => (
                  <Link
                    to={`../CostSharingAgreements/${row.agreement_id}`}
                    className="ui-link text-xs"
                  >
                    Open
                  </Link>
                ),
              },
            ]}
            emptyTitle="Every agreement is signed"
            emptyDescription="No student currently has an unsigned agreement."
          />
        </section>
      </div>
    </DashboardChildPageTemplate>
  );
};

export default CostSharingDashboard;
