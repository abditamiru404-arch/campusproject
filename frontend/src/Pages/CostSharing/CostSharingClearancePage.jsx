import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import DashboardChildPageTemplate from "../../ui/Templates/DashboardChildPageTemplate";
import CostSharingAgreementTable from "../../Components/costSharing/CostSharingAgreementTable";
import CostSharingClearanceActions from "../../Components/costSharing/CostSharingClearanceActions";
import CostSharingStatusBadge from "../../Components/costSharing/CostSharingStatusBadge";
import CostSharingSummaryCards from "../../Components/costSharing/CostSharingSummaryCards";
import { FilterSelect, SearchField } from "../../ui/common/TableControls";
import { EmptyState, InlineNotice } from "../../ui/common/States";
import { useAsyncData } from "../../hooks/useAsyncData";
import { useClientTable } from "../../hooks/useClientTable";
import { useToast } from "../../context/ToastContext";
import { listAgreements, updateClearance } from "../../api/costSharing";
import { getApiErrorMessage } from "../../utils/apiError";
import { getUserRole } from "../../utils/auth";
import { CLEARANCE_STATUS_OPTIONS } from "../../config/costSharing";
import {
  beneficiaryStatusLabel,
  canApproveClearance,
  deriveAgreementStats,
  formatMoney,
  semesterLabel,
} from "../../utils/costSharing";

/**
 * Clearance queue.
 *
 * The work list is "signed and waiting" plus "on hold". Approval is disabled
 * until the agreement is signed (the API returns 422 otherwise) and a Hold always
 * carries a reason, which the API stores as the agreement's remarks so the student
 * can read why registration is blocked.
 */
const CostSharingClearancePage = () => {
  const { showToast } = useToast();
  const role = getUserRole();
  const canApprove = canApproveClearance(role);

  const [statusFilter, setStatusFilter] = useState("PENDING");
  const [selectedId, setSelectedId] = useState(null);
  const [busy, setBusy] = useState(false);

  const request = useAsyncData(
    () => listAgreements(statusFilter ? { clearance_status: statusFilter } : {}),
    [statusFilter],
  );

  const rows = useMemo(() => request.data?.data || [], [request.data]);
  const stats = useMemo(() => deriveAgreementStats(rows), [rows]);

  const table = useClientTable(rows, {
    searchFields: ["student_id", "academic_year", (row) => row.student?.name],
    pageSize: 10,
  });

  const selected =
    rows.find((row) => row.agreement_id === selectedId) ||
    table.pageItems.find((row) => !row.agreement_signed) ||
    rows[0] ||
    null;

  const handleUpdate = async ({ clearance_status, remarks }) => {
    if (!selected) return;
    setBusy(true);
    try {
      await updateClearance(selected.agreement_id, { clearance_status, remarks });
      showToast(
        clearance_status === "HOLD"
          ? "Agreement placed on hold — the student sees the reason"
          : "Clearance approved",
      );
      request.reload();
    } catch (error) {
      showToast(getApiErrorMessage(error, "Clearance could not be updated."), "error");
    } finally {
      setBusy(false);
    }
  };

  const cards = [
    { label: "In this view", value: request.loading ? "…" : stats.total, hint: "Agreements matching the filter" },
    { label: "Signed", value: request.loading ? "…" : stats.signed, hint: "Ready for clearance review" },
    { label: "On hold", value: request.loading ? "…" : stats.hold, hint: "Blocked from registration" },
  ];

  return (
    <DashboardChildPageTemplate
      title="Cost-sharing clearance"
      description="Approve cost-sharing clearance so students can register, or place an agreement on hold with a reason."
      width="max-w-6xl"
      showBackButton={false}
      actions={
        <button type="button" className="ui-btn ui-btn-secondary" onClick={request.reload} disabled={request.loading}>
          Refresh
        </button>
      }
    >
      {!canApprove && (
        <InlineNotice tone="warning" title="Read-only view" className="mb-4">
          Approving clearance and placing agreements on hold require a Registrar,
          Admin or Finance Officer account. The API rejects these actions for other
          roles regardless of what this page shows.
        </InlineNotice>
      )}

      <CostSharingSummaryCards items={cards} columns={3} />

      <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <SearchField
          id="cs-clearance-search"
          label="Search clearance queue"
          value={table.query}
          onChange={table.setQuery}
          placeholder="Student ID or name"
        />
        <FilterSelect
          id="cs-clearance-status"
          label="Clearance status"
          value={statusFilter}
          onChange={setStatusFilter}
          options={CLEARANCE_STATUS_OPTIONS}
          placeholder="All statuses"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <CostSharingAgreementTable
            caption="Clearance queue"
            agreements={table.pageItems}
            loading={request.loading}
            error={request.error ? getApiErrorMessage(request.error) : null}
            onRetry={request.reload}
            emptyTitle="Nothing to clear in this view"
            emptyDescription="No agreement matches this clearance status yet."
            renderActions={(row) => (
              <button
                type="button"
                className="ui-btn ui-btn-secondary ui-btn-sm"
                onClick={() => setSelectedId(row.agreement_id)}
              >
                Review
              </button>
            )}
          />
        </div>

        <aside className="lg:col-span-1">
          {selected ? (
            <section className="ui-card ui-card-pad">
              <div className="mb-2 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="ui-card-title">Clearance review</h2>
                  <p className="truncate text-xs text-[var(--text-muted)]">
                    {selected.student?.name || selected.student_id} ·{" "}
                    <span className="font-mono">{selected.student_id}</span>
                  </p>
                </div>
                <CostSharingStatusBadge kind="clearance" value={selected.clearance_status} />
              </div>

              <dl className="mb-3 space-y-1.5 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--text-muted)]">Period</dt>
                  <dd className="text-[var(--text-primary)]">
                    {selected.academic_year} · {semesterLabel(selected.semester)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--text-muted)]">Agreement</dt>
                  <dd>
                    <CostSharingStatusBadge kind="signing" value={selected.agreement_signed} />
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--text-muted)]">Beneficiary</dt>
                  <dd className="text-right text-[var(--text-primary)]">
                    {beneficiaryStatusLabel(selected.beneficiary_status)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--text-muted)]">Total obligation</dt>
                  <dd className="tabular-nums text-[var(--text-primary)]">
                    {formatMoney(selected.total_obligation)}
                  </dd>
                </div>
                {selected.remarks && (
                  <div className="pt-1">
                    <dt className="text-[var(--text-muted)]">Remarks</dt>
                    <dd className="ui-wrap-anywhere text-[var(--text-primary)]">{selected.remarks}</dd>
                  </div>
                )}
              </dl>

              <CostSharingClearanceActions
                agreement={selected}
                canApprove={canApprove}
                submitting={busy}
                onUpdate={handleUpdate}
              />

              <Link
                to={`../CostSharingAgreements/${selected.agreement_id}`}
                className="ui-link mt-3 inline-block text-xs"
              >
                Open full agreement record
              </Link>
            </section>
          ) : (
            <EmptyState
              title="Select an agreement"
              description="Choose an agreement from the queue to review its clearance."
            />
          )}
        </aside>
      </div>
    </DashboardChildPageTemplate>
  );
};

export default CostSharingClearancePage;
