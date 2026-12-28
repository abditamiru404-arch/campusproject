import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FilePlus2 } from "lucide-react";
import DashboardChildPageTemplate from "../../ui/Templates/DashboardChildPageTemplate";
import CostSharingAgreementTable from "../../Components/costSharing/CostSharingAgreementTable";
import { FilterSelect, Pagination, SearchField } from "../../ui/common/TableControls";
import { InlineNotice } from "../../ui/common/States";
import { useAsyncData } from "../../hooks/useAsyncData";
import { useClientTable } from "../../hooks/useClientTable";
import { useToast } from "../../context/ToastContext";
import { useConfirm } from "../../context/ConfirmContext";
import { getApiErrorMessage } from "../../utils/apiError";
import { listAgreements, signAgreement } from "../../api/costSharing";
import {
  BENEFICIARY_STATUS_OPTIONS,
  CLEARANCE_STATUS_OPTIONS,
  COST_SHARING_SEMESTER_OPTIONS,
  SIGNING_STATUS_OPTIONS,
} from "../../config/costSharing";

/**
 * Agreement management list.
 *
 * Filtering strategy: `academic_year`, `semester` and `clearance_status` are
 * applied **by the API** (`GET /api/cost-sharing/agreements` supports exactly
 * those three). Student/name search, beneficiary status and signing status are
 * applied locally, because the endpoint has no query support for them and no
 * pagination — the full result set is returned and paged in the browser.
 */
const CostSharingAgreementsPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { showToast } = useToast();
  const { showConfirm } = useConfirm();
  const [signingId, setSigningId] = useState(null);

  const [serverFilters, setServerFilters] = useState({
    academic_year: searchParams.get("academic_year") || "",
    semester: searchParams.get("semester") || "",
    clearance_status: searchParams.get("clearance_status") || "",
  });
  const [beneficiaryFilter, setBeneficiaryFilter] = useState("");
  const [signingFilter, setSigningFilter] = useState("");

  const rowsRequest = useAsyncData(
    () => listAgreements(serverFilters),
    [serverFilters.academic_year, serverFilters.semester, serverFilters.clearance_status],
  );

  // A second, unfiltered read supplies the academic-year dropdown so the options
  // do not collapse to whatever the current filter returned.
  const facetsRequest = useAsyncData(() => listAgreements(), []);

  const allRows = useMemo(() => rowsRequest.data?.data || [], [rowsRequest.data]);
  const facetRows = useMemo(() => facetsRequest.data?.data || [], [facetsRequest.data]);

  const academicYearOptions = useMemo(() => {
    const years = new Set(facetRows.map((row) => row.academic_year).filter(Boolean));
    return [...years].sort().reverse().map((year) => ({ value: year, label: year }));
  }, [facetRows]);

  // Keep the URL in step with the server-side filters so the view is shareable
  // and survives a refresh.
  useEffect(() => {
    const next = new URLSearchParams();
    Object.entries(serverFilters).forEach(([key, value]) => {
      if (value) next.set(key, value);
    });
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverFilters]);

  const filteredRows = useMemo(() => {
    let rows = allRows;
    if (beneficiaryFilter) {
      rows = rows.filter((row) => row.beneficiary_status === beneficiaryFilter);
    }
    if (signingFilter) {
      rows = rows.filter((row) => Boolean(row.agreement_signed) === (signingFilter === "SIGNED"));
    }
    return rows;
  }, [allRows, beneficiaryFilter, signingFilter]);

  const table = useClientTable(filteredRows, {
    searchFields: [
      "student_id",
      "agreement_id",
      "academic_year",
      (row) => row.student?.name || row.Student?.name,
      (row) => row.student?.department_id,
    ],
    pageSize: 15,
  });

  const activeFilterCount =
    Object.values(serverFilters).filter(Boolean).length +
    (beneficiaryFilter ? 1 : 0) +
    (signingFilter ? 1 : 0);

  const handleSign = (agreement) => {
    showConfirm({
      title: "Sign this cost-sharing agreement?",
      message: `Mark the agreement for ${agreement.student_id} (${agreement.academic_year} Semester ${agreement.semester}) as signed. The signing is recorded against your account.`,
      confirmLabel: "Sign agreement",
      tone: "primary",
      onConfirm: async () => {
        setSigningId(agreement.agreement_id);
        try {
          await signAgreement(agreement.agreement_id);
          showToast("Agreement signed");
          rowsRequest.reload();
          facetsRequest.reload();
        } catch (error) {
          showToast(getApiErrorMessage(error, "The agreement could not be signed."), "error");
        } finally {
          setSigningId(null);
        }
      },
    });
  };

  const clearFilters = () => {
    setServerFilters({ academic_year: "", semester: "", clearance_status: "" });
    setBeneficiaryFilter("");
    setSigningFilter("");
    table.setQuery("");
  };

  return (
    <DashboardChildPageTemplate
      title="Cost-sharing agreements"
      description="Create, review and track the cost-sharing agreement that each student must sign before registering."
      width="max-w-6xl"
      showBackButton={false}
      actions={
        <Link to="../CostSharingAgreements/new" className="ui-btn ui-btn-primary">
          <FilePlus2 size={15} aria-hidden="true" /> New agreement
        </Link>
      }
    >
      <div className="mb-4 space-y-3">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <SearchField
            id="cs-search"
            label="Search agreements"
            value={table.query}
            onChange={table.setQuery}
            placeholder="Student ID, name or agreement ID"
          />
          <FilterSelect
            id="cs-filter-year"
            label="Academic year"
            value={serverFilters.academic_year}
            onChange={(value) => setServerFilters((previous) => ({ ...previous, academic_year: value }))}
            options={academicYearOptions}
            placeholder="All academic years"
          />
          <FilterSelect
            id="cs-filter-semester"
            label="Semester"
            value={serverFilters.semester}
            onChange={(value) => setServerFilters((previous) => ({ ...previous, semester: value }))}
            options={COST_SHARING_SEMESTER_OPTIONS}
            placeholder="All semesters"
          />
          <FilterSelect
            id="cs-filter-beneficiary"
            label="Beneficiary status"
            value={beneficiaryFilter}
            onChange={setBeneficiaryFilter}
            options={BENEFICIARY_STATUS_OPTIONS}
            placeholder="All beneficiary statuses"
          />
          <FilterSelect
            id="cs-filter-signing"
            label="Signing status"
            value={signingFilter}
            onChange={setSigningFilter}
            options={SIGNING_STATUS_OPTIONS}
            placeholder="All signing statuses"
          />
          <FilterSelect
            id="cs-filter-clearance"
            label="Clearance status"
            value={serverFilters.clearance_status}
            onChange={(value) => setServerFilters((previous) => ({ ...previous, clearance_status: value }))}
            options={CLEARANCE_STATUS_OPTIONS}
            placeholder="All clearance statuses"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-[var(--text-muted)]">
            {rowsRequest.loading
              ? "Loading agreements…"
              : `${table.filteredCount} of ${allRows.length} agreement(s) shown`}
            {activeFilterCount > 0 && ` · ${activeFilterCount} filter(s) active`}
          </p>
          {activeFilterCount > 0 && (
            <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm" onClick={clearFilters}>
              Clear filters
            </button>
          )}
        </div>
      </div>

      <CostSharingAgreementTable
        agreements={table.pageItems}
        loading={rowsRequest.loading}
        error={rowsRequest.error ? getApiErrorMessage(rowsRequest.error) : null}
        onRetry={rowsRequest.reload}
        emptyTitle={activeFilterCount > 0 || table.query ? "No agreements match these filters" : "No agreements yet"}
        emptyDescription={
          activeFilterCount > 0 || table.query
            ? "Adjust or clear the filters to see more agreements."
            : "Create the first agreement for a student and academic period."
        }
        emptyAction={
          <Link to="../CostSharingAgreements/new" className="ui-btn ui-btn-primary ui-btn-sm">
            New agreement
          </Link>
        }
        renderActions={(row) => (
          <>
            <Link
              to={`../CostSharingAgreements/${row.agreement_id}`}
              className="ui-btn ui-btn-secondary ui-btn-sm"
            >
              View
            </Link>
            <Link
              to={`../CostSharingAgreements/${row.agreement_id}/edit`}
              className="ui-btn ui-btn-ghost ui-btn-sm"
            >
              Edit
            </Link>
            {!row.agreement_signed && (
              <button
                type="button"
                className="ui-btn ui-btn-ghost ui-btn-sm"
                onClick={() => handleSign(row)}
                disabled={signingId === row.agreement_id}
              >
                {signingId === row.agreement_id ? "Signing…" : "Sign"}
              </button>
            )}
          </>
        )}
      />

      <div className="mt-2">
        <Pagination
          page={table.page}
          pageCount={table.pageCount}
          total={table.filteredCount}
          pageSize={table.pageSize}
          onPageChange={table.setPage}
          label="agreements"
        />
      </div>

      <InlineNotice tone="info" className="mt-4">
        Academic year, semester and clearance status are filtered by the server.
        Search, beneficiary and signing filters are applied to the returned set,
        because the endpoint does not accept them as query parameters yet.
      </InlineNotice>
    </DashboardChildPageTemplate>
  );
};

export default CostSharingAgreementsPage;
