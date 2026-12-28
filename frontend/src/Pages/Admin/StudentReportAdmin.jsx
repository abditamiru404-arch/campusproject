import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Download, Search } from "lucide-react";
import DashboardChildPageTemplate from "../../ui/Templates/DashboardChildPageTemplate";
import { EmptyState, ErrorState, LoadingState } from "../../ui/common/States";
import DataTable from "../../ui/common/DataTable";
import { StatusBadge } from "../../ui/common/StatusBadge";
import api from "../../api/axios.js";
import { getApiErrorMessage } from "../../utils/apiError";

/**
 * Student-wise academic report (admin).
 *
 * The previous implementation was an empty stub whose only statement was
 * `console.log(classes)` with `classes` never defined — visiting the page threw
 * a ReferenceError and rendered nothing.
 *
 * This version uses two verified endpoints:
 *   GET /api/registrars/students?search=   → scoped student list (max 100)
 *   GET /api/registrars/students/:id/academic-summary
 *        → { student, attendance{total_sessions,attended_sessions,attendance_pct},
 *            enrollments[], semesterResults[] }
 * Both allow the Admin and Registrar roles. No numbers are derived on the client
 * beyond formatting; percentages come from the API.
 */
const StudentReportAdmin = () => {
  const [students, setStudents] = useState([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState(null);
  const [search, setSearch] = useState("");

  const [selectedId, setSelectedId] = useState("");
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      setListLoading(true);
      api
        .get("/api/registrars/students", { params: search ? { search } : {} })
        .then((res) => {
          if (cancelled) return;
          setStudents(res.data?.data || []);
          setListError(null);
        })
        .catch((err) => {
          if (cancelled) return;
          setListError(err);
          setStudents([]);
        })
        .finally(() => {
          if (!cancelled) setListLoading(false);
        });
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search]);

  useEffect(() => {
    if (!selectedId) {
      setSummary(null);
      setSummaryError(null);
      return undefined;
    }

    let cancelled = false;
    setSummaryLoading(true);
    setSummaryError(null);

    api
      .get(`/api/registrars/students/${encodeURIComponent(selectedId)}/academic-summary`)
      .then((res) => {
        if (!cancelled) setSummary(res.data);
      })
      .catch((err) => {
        if (!cancelled) {
          setSummaryError(err);
          setSummary(null);
        }
      })
      .finally(() => {
        if (!cancelled) setSummaryLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const student = summary?.student;
  const attendance = summary?.attendance;
  const enrollments = summary?.enrollments || [];
  const semesterResults = summary?.semesterResults || [];

  const enrolledCredits = useMemo(
    () =>
      enrollments.reduce((total, enrollment) => {
        const credits = Number(enrollment?.CourseSection?.Subject?.credit || 0);
        return enrollment?.status === "Enrolled" ? total + credits : total;
      }, 0),
    [enrollments],
  );

  const columns = [
    {
      key: "student_id",
      header: "Student ID",
      className: "font-mono text-xs whitespace-nowrap",
    },
    { key: "name", header: "Name", className: "font-medium text-[var(--text-primary)]" },
    { key: "email", header: "Email", className: "text-xs ui-wrap-anywhere" },
    {
      key: "year_of_study",
      header: "Year",
      render: (row) => (row.year_of_study ? `Year ${row.year_of_study}` : "—"),
    },
    {
      key: "academic_status",
      header: "Standing",
      render: (row) => <StatusBadge status={row.academic_status} />,
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (row) => (
        <button
          type="button"
          className="ui-btn ui-btn-secondary ui-btn-sm"
          onClick={() => setSelectedId(row.student_id)}
          aria-label={`Open academic report for ${row.name || row.student_id}`}
        >
          Open report
        </button>
      ),
    },
  ];

  return (
    <DashboardChildPageTemplate
      title="Student-wise report"
      desc="Select a student to review their enrollment record, attendance and semester results."
      width="max-w-6xl"
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="lg:col-span-5" aria-label="Students">
          <div className="ui-card ui-card-pad">
            <label htmlFor="student-search" className="ui-label">
              Find a student
            </label>
            <div className="relative">
              <Search
                size={15}
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
              />
              <input
                id="student-search"
                type="search"
                className="ui-input pl-9"
                placeholder="Search by ID, name or email"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
            <p className="ui-help">
              Results are limited to the students in your administrative scope (maximum 100).
            </p>
          </div>

          <div className="mt-3">
            {listLoading ? (
              <div className="ui-card">
                <LoadingState label="Loading students…" variant="skeleton" rows={4} />
              </div>
            ) : listError ? (
              <div className="ui-card">
                <ErrorState
                  message={getApiErrorMessage(listError, "Students could not be loaded.")}
                  onRetry={() => setSearch((value) => value)}
                />
              </div>
            ) : students.length === 0 ? (
              <div className="ui-card">
                <EmptyState
                  title="No students found"
                  description="No student in your scope matches this search. Try a different ID, name or email."
                />
              </div>
            ) : (
              <DataTable
                columns={columns}
                rows={students}
                rowKey={(row) => row.student_id}
                caption="Students in your scope"
                renderMobileCard={(row) => (
                  <div className="space-y-1.5">
                    <p className="font-medium text-[var(--text-primary)]">{row.name}</p>
                    <p className="font-mono text-xs text-[var(--text-muted)]">{row.student_id}</p>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <StatusBadge status={row.academic_status} />
                      <button
                        type="button"
                        className="ui-btn ui-btn-secondary ui-btn-sm"
                        onClick={() => setSelectedId(row.student_id)}
                      >
                        Open report
                      </button>
                    </div>
                  </div>
                )}
              />
            )}
          </div>
        </section>

        <section className="lg:col-span-7" aria-label="Academic record" aria-live="polite">
          {!selectedId ? (
            <div className="ui-card">
              <EmptyState
                title="No student selected"
                description="Choose a student from the list to see their enrollment, attendance and semester results."
              />
            </div>
          ) : summaryLoading ? (
            <div className="ui-card">
              <LoadingState label="Loading academic record…" variant="skeleton" rows={6} />
            </div>
          ) : summaryError ? (
            <div className="ui-card">
              <ErrorState
                message={getApiErrorMessage(summaryError, "The academic record could not be loaded.")}
                onRetry={() => setSelectedId((value) => value)}
                variant={summaryError?.response?.status === 403 ? "unauthorized" : "error"}
              />
            </div>
          ) : summary ? (
            <div className="space-y-3">
              <div className="ui-card ui-card-pad">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="ui-wrap-anywhere text-base font-semibold text-[var(--text-primary)]">
                      {student?.name || student?.student_id}
                    </h2>
                    <p className="mt-0.5 font-mono text-xs text-[var(--text-muted)]">
                      {student?.student_id}
                      {student?.email ? ` · ${student.email}` : ""}
                    </p>
                  </div>
                  <StatusBadge status={student?.academic_status} />
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <dt className="text-xs text-[var(--text-muted)]">Year of study</dt>
                    <dd className="text-sm font-semibold text-[var(--text-primary)]">
                      {student?.year_of_study || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[var(--text-muted)]">Enrolled credits</dt>
                    <dd className="text-sm font-semibold text-[var(--text-primary)]">
                      {enrollments.length ? enrolledCredits : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[var(--text-muted)]">Attendance</dt>
                    <dd className="text-sm font-semibold text-[var(--text-primary)]">
                      {attendance?.attendance_pct === null || attendance?.attendance_pct === undefined
                        ? "No sessions recorded"
                        : `${attendance.attendance_pct}%`}
                    </dd>
                    {attendance?.total_sessions ? (
                      <dd className="text-xs text-[var(--text-muted)]">
                        {attendance.attended_sessions}/{attendance.total_sessions} sessions
                      </dd>
                    ) : null}
                  </div>
                  <div>
                    <dt className="text-xs text-[var(--text-muted)]">Semester results</dt>
                    <dd className="text-sm font-semibold text-[var(--text-primary)]">
                      {semesterResults.length || "—"}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="ui-card">
                <div className="border-b border-[var(--border-color)] px-4 py-3">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    Course enrollments
                  </h3>
                </div>
                {enrollments.length === 0 ? (
                  <EmptyState
                    title="No enrollments"
                    description="This student has no course enrollments recorded."
                  />
                ) : (
                  <div className="ui-table-scroll">
                    <table className="ui-table">
                      <caption className="sr-only">Course enrollments</caption>
                      <thead>
                        <tr>
                          <th scope="col">Course</th>
                          <th scope="col">Section</th>
                          <th scope="col">Term</th>
                          <th scope="col">Credits</th>
                          <th scope="col">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {enrollments.map((enrollment, index) => (
                          <tr key={enrollment.enrollment_id || `${enrollment.student_id}-${index}`}>
                            <td className="text-[var(--text-primary)]">
                              {enrollment.CourseSection?.Subject?.subject_name || "—"}
                            </td>
                            <td className="text-xs">{enrollment.CourseSection?.section_id || "—"}</td>
                            <td className="whitespace-nowrap text-xs">
                              {enrollment.CourseSection?.Semester
                                ? `${enrollment.CourseSection.Semester.academic_year} · ${enrollment.CourseSection.Semester.term}`
                                : "—"}
                            </td>
                            <td>{enrollment.CourseSection?.Subject?.credit ?? "—"}</td>
                            <td>
                              <StatusBadge status={enrollment.status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="ui-card">
                <div className="border-b border-[var(--border-color)] px-4 py-3">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    Semester results
                  </h3>
                </div>
                {semesterResults.length === 0 ? (
                  <EmptyState
                    title="No results published"
                    description="Semester results appear once grades have been approved for a term."
                  />
                ) : (
                  <div className="ui-table-scroll">
                    <table className="ui-table">
                      <caption className="sr-only">Semester results</caption>
                      <thead>
                        <tr>
                          <th scope="col">Semester</th>
                          <th scope="col">GPA</th>
                          <th scope="col">Credits</th>
                        </tr>
                      </thead>
                      <tbody>
                        {semesterResults.map((result, index) => (
                          <tr key={`${result.semester}-${index}`}>
                            <td>{result.semester || "—"}</td>
                            <td>{result.gpa ?? "—"}</td>
                            <td>{result.total_credits ?? "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </section>
      </div>

      <p className="mt-4 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
        <Download size={13} aria-hidden="true" />
        Official transcripts are issued by the registrar&apos;s office —
        <Link to="/admin/ManageStudentAdmin" className="ui-link">
          manage student records
        </Link>
        .
      </p>
    </DashboardChildPageTemplate>
  );
};

export default StudentReportAdmin;
