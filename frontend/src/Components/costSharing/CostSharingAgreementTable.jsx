import { Link } from "react-router-dom";
import DataTable from "../../ui/common/DataTable";
import CostSharingStatusBadge from "./CostSharingStatusBadge";
import {
  beneficiaryStatusLabel,
  formatMoney,
  semesterLabel,
} from "../../utils/costSharing";

/**
 * CostSharingAgreementTable — the agreement list.
 *
 * Built on the shared `DataTable`, so loading/error/empty states, horizontal
 * scrolling, sticky student column and the mobile card rendering all behave like
 * every other table in the SIS. The student name column uses the `student`
 * association the API includes with each row; when a row has no association the
 * student ID is shown instead of inventing a name.
 */
const CostSharingAgreementTable = ({
  agreements = [],
  loading = false,
  error = null,
  onRetry,
  renderActions,
  emptyTitle = "No cost-sharing agreements found",
  emptyDescription = "Agreements appear here once a Registrar or Finance Officer creates one for a student.",
  emptyAction = null,
  caption = "Cost-sharing agreements",
}) => {
  const columns = [
    {
      key: "student",
      header: "Student",
      headerClassName: "ui-col-name",
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-[var(--text-primary)]">
            {row.student?.name || row.Student?.name || "—"}
          </p>
          <p className="font-mono text-xs text-[var(--text-muted)]">{row.student_id}</p>
        </div>
      ),
    },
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
    {
      key: "beneficiary_status",
      header: "Beneficiary",
      render: (row) => beneficiaryStatusLabel(row.beneficiary_status),
    },
    {
      key: "tuition_cost",
      header: "Tuition",
      align: "right",
      render: (row) => <span className="tabular-nums">{formatMoney(row.tuition_cost)}</span>,
    },
    {
      key: "food_cost",
      header: "Food",
      align: "right",
      render: (row) => <span className="tabular-nums">{formatMoney(row.food_cost)}</span>,
    },
    {
      key: "dormitory_cost",
      header: "Dormitory",
      align: "right",
      render: (row) => <span className="tabular-nums">{formatMoney(row.dormitory_cost)}</span>,
    },
    {
      key: "total_obligation",
      header: "Total obligation",
      align: "right",
      render: (row) => (
        <span className="font-semibold tabular-nums text-[var(--text-primary)]">
          {formatMoney(row.total_obligation)}
        </span>
      ),
    },
    {
      key: "signing",
      header: "Signing",
      render: (row) => <CostSharingStatusBadge kind="signing" value={row.agreement_signed} />,
    },
    {
      key: "clearance",
      header: "Clearance",
      render: (row) => <CostSharingStatusBadge kind="clearance" value={row.clearance_status} />,
    },
  ];

  if (renderActions) {
    columns.push({
      key: "actions",
      header: "Actions",
      className: "whitespace-nowrap",
      render: renderActions,
    });
  }

  return (
    <DataTable
      caption={caption}
      columns={columns}
      rows={agreements}
      loading={loading}
      error={error}
      onRetry={onRetry}
      stickyFirstColumn
      rowKey={(row, index) => row.agreement_id || row.id || index}
      emptyTitle={emptyTitle}
      emptyDescription={emptyDescription}
      emptyAction={emptyAction}
      renderMobileCard={(row, index) => (
        <div key={row.agreement_id || index} className="space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                {row.student?.name || row.Student?.name || row.student_id}
              </p>
              <p className="font-mono text-[11px] text-[var(--text-muted)]">
                {row.student_id} · {row.academic_year} · {semesterLabel(row.semester)}
              </p>
            </div>
            <p className="shrink-0 text-sm font-semibold tabular-nums text-[var(--text-primary)]">
              {formatMoney(row.total_obligation)}
            </p>
          </div>

          <p className="text-xs text-[var(--text-muted)]">
            {beneficiaryStatusLabel(row.beneficiary_status)}
          </p>

          <div className="flex flex-wrap items-center gap-1.5">
            <CostSharingStatusBadge kind="signing" value={row.agreement_signed} />
            <CostSharingStatusBadge kind="clearance" value={row.clearance_status} />
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Link
              to={`../CostSharingAgreements/${row.agreement_id}`}
              className="ui-btn ui-btn-secondary ui-btn-sm"
            >
              View
            </Link>
            {renderActions?.(row, index)}
          </div>
        </div>
      )}
    />
  );
};

export default CostSharingAgreementTable;
