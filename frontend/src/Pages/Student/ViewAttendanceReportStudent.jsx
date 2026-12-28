import { useMemo } from "react";
import { Link } from "react-router-dom";
import DashboardChildPageTemplate from "../../ui/Templates/DashboardChildPageTemplate";
import DataTable from "../../ui/common/DataTable";
import { EmptyState, ErrorState, LoadingState } from "../../ui/common/States";
import { AttendanceBadge } from "../../ui/common/StatusBadge";
import useAsyncData from "../../hooks/useAsyncData";
import api from "../../api/axios";
import { getApiErrorMessage } from "../../utils/apiError";

/**
 * Student attendance report.
 *
 * Data comes only from `GET /api/attendance/student` (`data.students` with
 * `present`, `total_classes` and `subject_wise[]`). Nothing is estimated — when
 * a subject has no recorded classes the percentage renders as "—" instead of a
 * misleading 100%.
 *
 * UX fixes: real loading skeleton, an error state with retry, an explicit empty
 * state, a labelled progress bar, and a responsive table that becomes subject
 * cards on small screens.
 */
const ViewAttendanceReportStudent = () => {
  const { data, loading, error, reload } = useAsyncData(async () => {
    const res = await api.get("/api/attendance/student");
    return res.data?.students || null;
  }, []);

  const student = data;
  const subjectWise = useMemo(() => student?.subject_wise || [], [student]);

  const overallPercentage =
    student && Number(student.total_classes) > 0
      ? (Number(student.present) / Number(student.total_classes)) * 100
      : null;

  const columns = [
    {
      key: "subject_name",
      header: "Subject",
      className: "font-medium text-[var(--text-primary)]",
    },
    { key: "total_classes", header: "Classes held", align: "center" },
    { key: "present", header: "Present", align: "center" },
    { key: "absent", header: "Absent", align: "center" },
    {
      key: "percentage",
      header: "Attendance",
      render: (row) => {
        const total = Number(row.total_classes);
        const pct = total > 0 ? (Number(row.present) / total) * 100 : null;
        return pct === null ? (
          <span className="text-[var(--text-muted)]">Not recorded</span>
        ) : (
          <AttendanceBadge percentage={pct} />
        );
      },
    },
  ];

  return (
    <DashboardChildPageTemplate
      title="My attendance"
      desc="Subject-wise attendance recorded by your instructors."
      width="max-w-5xl"
      actions={
        <Link to="../ViewExamResultStudent" className="ui-btn ui-btn-secondary ui-btn-sm">
          Exam results
        </Link>
      }
    >
      {loading ? (
        <div className="ui-card">
          <LoadingState label="Loading your attendance…" variant="skeleton" rows={6} />
        </div>
      ) : error ? (
        <div className="ui-card">
          <ErrorState
            message={getApiErrorMessage(error, "Your attendance could not be loaded.")}
            onRetry={reload}
            variant={error?.response?.status === 403 ? "unauthorized" : "error"}
          />
        </div>
      ) : !student ? (
        <div className="ui-card">
          <EmptyState
            title="No attendance record"
            description="No attendance has been recorded for your enrollment yet. Attendance appears here once an instructor marks a session."
          />
        </div>
      ) : (
        <div className="space-y-4">
          {/* Overall summary */}
          <section className="ui-card ui-card-pad">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="ui-section-title mb-1">Overall attendance</h2>
                <p className="text-2xl font-bold text-[var(--text-primary)]">
                  {overallPercentage === null ? "—" : `${overallPercentage.toFixed(1)}%`}
                </p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  {student.present} of {student.total_classes} recorded classes attended
                </p>
              </div>

              {overallPercentage !== null && (
                <div className="w-full sm:w-64">
                  <div
                    className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-hover)]"
                    role="progressbar"
                    aria-valuenow={Math.round(overallPercentage)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Overall attendance percentage"
                  >
                    <div
                      className={`h-full rounded-full ${
                        overallPercentage >= 85
                          ? "bg-[var(--success-600)]"
                          : overallPercentage >= 75
                            ? "bg-[var(--warning-600)]"
                            : "bg-[var(--danger-600)]"
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, overallPercentage))}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-right text-xs text-[var(--text-muted)]">
                    <AttendanceBadge percentage={overallPercentage} />
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* Subject-wise */}
          <section>
            <h2 className="ui-card-title mb-2">Subject breakdown</h2>
            <DataTable
              columns={columns}
              rows={subjectWise}
              rowKey={(row) => row.subject_id || row.subject_name}
              caption="Subject-wise attendance"
              emptyTitle="No subject attendance yet"
              emptyDescription="Once instructors record sessions for your registered subjects, the per-subject breakdown appears here."
              renderMobileCard={(row) => {
                const total = Number(row.total_classes);
                const pct = total > 0 ? (Number(row.present) / total) * 100 : null;
                return (
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-medium text-[var(--text-primary)]">{row.subject_name}</p>
                      {pct === null ? (
                        <span className="text-xs text-[var(--text-muted)]">Not recorded</span>
                      ) : (
                        <AttendanceBadge percentage={pct} />
                      )}
                    </div>
                    <dl className="grid grid-cols-3 gap-1 text-xs">
                      <div>
                        <dt className="text-[var(--text-muted)]">Held</dt>
                        <dd className="font-medium">{row.total_classes}</dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-muted)]">Present</dt>
                        <dd className="font-medium">{row.present}</dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-muted)]">Absent</dt>
                        <dd className="font-medium">{row.absent}</dd>
                      </div>
                    </dl>
                  </div>
                );
              }}
            />
          </section>
        </div>
      )}
    </DashboardChildPageTemplate>
  );
};

export default ViewAttendanceReportStudent;
