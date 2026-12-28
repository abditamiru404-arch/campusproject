import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { FilePlus2 } from "lucide-react";
import DashboardChildPageTemplate from "../../ui/Templates/DashboardChildPageTemplate";
import CostSharingSummaryCards from "../../Components/costSharing/CostSharingSummaryCards";
import CostSharingStatusBadge from "../../Components/costSharing/CostSharingStatusBadge";
import CostSharingEligibilityCard from "../../Components/costSharing/CostSharingEligibilityCard";
import DataTable from "../../ui/common/DataTable";
import { ErrorState, InlineNotice, LoadingState } from "../../ui/common/States";
import api from "../../api/axios";
import { getEligibility, getStudentSummary } from "../../api/costSharing";
import { useAsyncData } from "../../hooks/useAsyncData";
import { getApiErrorMessage } from "../../utils/apiError";
import { getUserRole } from "../../utils/auth";
import {
  canManageCostSharing,
  formatMoney,
  groupAgreementsByAcademicYear,
  semesterLabel,
  toCostSharingPeriod,
} from "../../utils/costSharing";

/**
 * Student cost-sharing summary.
 *
 * Two entry points share this page:
 *  • student panel — no `:studentId`, resolved from `/api/students/me/overview`;
 *  • staff panel  — `…/CostSharingStudents/:studentId/summary`.
 *
 * The cumulative total is the sum of recorded obligations. The API's own note is
 * shown verbatim so the figure is never read as debt or an outstanding balance —
 * this module records no payments.
 */
const CostSharingStudentSummaryPage = () => {
  const { studentId: routeStudentId } = useParams();
  const role = getUserRole();
  const isManager = canManageCostSharing(role);

  const selfRequest = useAsyncData(
    () =>
      routeStudentId
        ? Promise.resolve(null)
        : api
            .get("/api/students/me/overview")
            .then((response) => response.data?.student || null),
    [routeStudentId],
  );

  const studentId = routeStudentId || selfRequest.data?.student_id || null;

  const summaryRequest = useAsyncData(
    () => (studentId ? getStudentSummary(studentId) : Promise.resolve(null)),
    [studentId],
  );

  const activeSemesterRequest = useAsyncData(
    () =>
      api.get("/api/semesters").then((response) => {
        const list = response.data?.data || [];
        return (
          list.find((semester) => semester.is_active) ||
          [...list].sort((left, right) => String(right.academic_year).localeCompare(String(left.academic_year)))[0] ||
          null
        );
      }),
    [],
  );

  const summary = summaryRequest.data;
  const agreements = useMemo(() => summary?.semester_agreements || [], [summary]);

  const period = useMemo(() => {
    const semester = activeSemesterRequest.data;
    if (!semester) return null;
    return toCostSharingPeriod(semester);
  }, [activeSemesterRequest.data]);

  const eligibilityRequest = useAsyncData(
    () => (studentId && period ? getEligibility(studentId, period) : Promise.resolve(null)),
    [studentId, period?.academic_year, period?.semester],
  );

  const historyGroups = useMemo(() => groupAgreementsByAcademicYear(agreements), [agreements]);

  const cards = summary
    ? [
        { label: "Agreements", value: summary.agreement_count, hint: `${summary.academic_years_covered?.length || 0} academic year(s)` },
        { label: "Signed", value: summary.signed_agreements, hint: "Agreement signed by the student" },
        { label: "Approved", value: summary.approved_agreements, hint: "Clearance approved" },
        { label: "Pending", value: summary.pending_agreements, hint: "Clearance awaiting decision" },
        { label: "On hold", value: summary.hold_agreements, hint: "Blocked from registration" },
        {
          label: "Cumulative obligation",
          value: formatMoney(summary.total_obligation),
          hint: "Tuition + food + dormitory, all recorded agreements",
        },
      ]
    : [];

  if (!routeStudentId && selfRequest.loading) {
    return (
      <DashboardChildPageTemplate title="My cost-sharing" width="max-w-5xl" showBackButton={false}>
        <LoadingState label="Loading your student record…" />
      </DashboardChildPageTemplate>
    );
  }

  if (!routeStudentId && selfRequest.error) {
    return (
      <DashboardChildPageTemplate title="My cost-sharing" width="max-w-5xl" showBackButton={false}>
        <ErrorState
          title="Your student record could not be loaded"
          message={getApiErrorMessage(selfRequest.error)}
          onRetry={selfRequest.reload}
        />
      </DashboardChildPageTemplate>
    );
  }

  return (
    <DashboardChildPageTemplate
      title={isManager && routeStudentId ? "Student cost-sharing summary" : "My cost-sharing"}
      description={
        isManager && routeStudentId
          ? "Every agreement and the cumulative agreed obligation for this student."
          : "Your cost-sharing agreements, their signing and clearance status, and what they mean for registration."
      }
      width="max-w-5xl"
      showBackButton={Boolean(routeStudentId)}
    >
      {summaryRequest.loading && <LoadingState label="Loading cost-sharing summary…" />}

      {summaryRequest.error && (
        <ErrorState
          title="Summary could not be loaded"
          message={getApiErrorMessage(summaryRequest.error)}
          onRetry={summaryRequest.reload}
        />
      )}

      {summary && (
        <>
          <section className="ui-card ui-card-pad mb-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="ui-card-title">{summary.student_name || studentId}</h2>
                <p className="font-mono text-xs text-[var(--text-muted)]">{summary.student_id || studentId}</p>
              </div>
              {summary.academic_years_covered?.length > 0 && (
                <p className="text-xs text-[var(--text-muted)]">
                  Academic years: {summary.academic_years_covered.join(", ")}
                </p>
              )}
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="rounded-lg border border-[var(--border-color)] p-3">
                <p className="ui-kpi-label">Tuition obligation</p>
                <p className="tabular-nums text-sm font-semibold text-[var(--text-primary)]">
                  {formatMoney(summary.tuition_obligation_total)}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--border-color)] p-3">
                <p className="ui-kpi-label">Food obligation</p>
                <p className="tabular-nums text-sm font-semibold text-[var(--text-primary)]">
                  {formatMoney(summary.food_obligation_total)}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--border-color)] p-3">
                <p className="ui-kpi-label">Dormitory obligation</p>
                <p className="tabular-nums text-sm font-semibold text-[var(--text-primary)]">
                  {formatMoney(summary.dormitory_obligation_total)}
                </p>
              </div>
            </div>

            {summary.note && (
              <p className="mt-3 text-xs leading-relaxed text-[var(--text-muted)]">{summary.note}</p>
            )}
          </section>

          <CostSharingSummaryCards items={cards} columns={3} />

          <div className="mb-4">
            {period ? (
              <CostSharingEligibilityCard
                eligibility={eligibilityRequest.data}
                period={period}
                loading={eligibilityRequest.loading}
                error={
                  eligibilityRequest.error
                    ? getApiErrorMessage(eligibilityRequest.error, "Eligibility could not be checked.")
                    : null
                }
                onRetry={eligibilityRequest.reload}
                actions={
                  <Link
                    to={isManager ? "../CostSharingAgreements" : "../CourseRegistrationStudent"}
                    className="ui-btn ui-btn-secondary ui-btn-sm"
                  >
                    {isManager ? "View all agreements" : "Go to course registration"}
                  </Link>
                }
              />
            ) : (
              <InlineNotice tone="info" title="Semester not resolved">
                No active academic term could be resolved, so registration
                eligibility is not shown. Ask the registrar to activate the current
                semester.
              </InlineNotice>
            )}
          </div>

          {agreements.length === 0 ? (
            <div className="ui-card ui-card-pad">
              <p className="text-sm font-semibold text-[var(--text-primary)]">No agreements recorded</p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                No cost-sharing agreement exists for this student yet. The registrar
                or finance office creates the agreement for each academic period.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {historyGroups.map((group) => (
                <section key={group.academicYear}>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h2 className="ui-card-title">{group.academicYear}</h2>
                    <span className="text-xs text-[var(--text-muted)]">
                      {group.rows.length} agreement(s)
                    </span>
                  </div>

                  <DataTable
                    caption={`Agreements for ${group.academicYear}`}
                    rows={group.rows}
                    rowKey={(row) => row.agreement_id}
                    columns={[
                      {
                        key: "semester",
                        header: "Semester",
                        render: (row) => semesterLabel(row.semester),
                      },
                      {
                        key: "total_obligation",
                        header: "Total obligation",
                        align: "right",
                        render: (row) => (
                          <span className="tabular-nums">{formatMoney(row.total_obligation)}</span>
                        ),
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
                        key: "signing",
                        header: "Signing",
                        render: (row) => <CostSharingStatusBadge kind="signing" value={row.agreement_signed} />,
                      },
                      {
                        key: "clearance",
                        header: "Clearance",
                        render: (row) => <CostSharingStatusBadge kind="clearance" value={row.clearance_status} />,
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
                            Details
                          </Link>
                        ),
                      },
                    ]}
                    renderMobileCard={(row) => (
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-semibold text-[var(--text-primary)]">
                            {semesterLabel(row.semester)}
                          </p>
                          <p className="text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                            {formatMoney(row.total_obligation)}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <CostSharingStatusBadge kind="signing" value={row.agreement_signed} />
                          <CostSharingStatusBadge kind="clearance" value={row.clearance_status} />
                        </div>
                        <Link
                          to={`../CostSharingAgreements/${row.agreement_id}`}
                          className="ui-link text-xs"
                        >
                          Details
                        </Link>
                      </div>
                    )}
                  />
                </section>
              ))}
            </div>
          )}

          {isManager && routeStudentId && (
            <div className="mt-4">
              <Link
                to={`../CostSharingAgreements/new?student_id=${encodeURIComponent(studentId)}`}
                className="ui-btn ui-btn-secondary ui-btn-sm"
              >
                <FilePlus2 size={14} aria-hidden="true" /> Add agreement for this student
              </Link>
            </div>
          )}
        </>
      )}
    </DashboardChildPageTemplate>
  );
};

export default CostSharingStudentSummaryPage;
