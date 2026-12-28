import { Link } from "react-router-dom";
import {
  Award,
  BarChart2,
  BookOpen,
  Calendar,
  GraduationCap,
  ShieldCheck,
  User,
} from "lucide-react";
import api from "../../api/axios";
import DataTable from "../../ui/common/DataTable";
import { EmptyState, ErrorState, LoadingState } from "../../ui/common/States";
import { StatusBadge } from "../../ui/common/StatusBadge";
import useAsyncData from "../../hooks/useAsyncData";
import { getApiErrorMessage } from "../../utils/apiError";

/**
 * Student dashboard.
 *
 * Preserved: single `GET /api/students/me/overview` call, same fields, same
 * quick links. Every figure shown is the value the backend returned — missing
 * values render as "—" rather than a fabricated 0/100%.
 *
 * Improved: consistent KPI tiles from the design system, real loading and error
 * states with retry, responsive course table (cards under `md`), and an
 * academic-standing badge that states the status in words.
 */
const StudentPanelDashboard = () => {
  const { data, loading, error, reload } = useAsyncData(async () => {
    const res = await api.get("/api/students/me/overview");
    return res.data || null;
  }, []);

  if (loading) {
    return (
      <div className="ui-page">
        <LoadingState label="Loading your academic overview…" variant="skeleton" rows={8} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="ui-page">
        <div className="ui-card">
          <ErrorState
            variant={error?.response?.status === 403 ? "unauthorized" : "error"}
            message={getApiErrorMessage(error, "Your academic overview could not be loaded.")}
            onRetry={reload}
          />
        </div>
      </div>
    );
  }

  const student = data?.student;
  const department = data?.department;
  const activeSemester = data?.active_semester;
  const summary = data?.summary || {};
  const enrollments = data?.enrollments || [];
  const recentGrades = data?.recent_grades || [];

  const kpis = [
    {
      label: "Registered credits",
      value: summary.registered_credits != null ? `${summary.registered_credits}` : "—",
      hint: "Active term load",
      icon: BookOpen,
      to: "CourseRegistrationStudent",
    },
    {
      label: "Enrolled courses",
      value: summary.enrolled_courses != null ? `${summary.enrolled_courses}` : "—",
      hint: "View timetable",
      icon: Calendar,
      to: "MyScheduleStudent",
    },
    {
      label: "Overall attendance",
      value:
        summary.overall_attendance_pct != null
          ? `${summary.overall_attendance_pct}%`
          : "—",
      hint: "Attendance log",
      icon: BarChart2,
      to: "ViewAttendanceReportStudent",
    },
    {
      label: "Cumulative GPA",
      value: summary.cumulative_gpa != null ? summary.cumulative_gpa : "—",
      hint: "Grades & transcript",
      icon: Award,
      to: "AcademicTranscriptStudent",
    },
  ];

  const courseColumns = [
    {
      key: "course",
      header: "Course",
      render: (enrollment) => (
        <div>
          <p className="font-medium text-[var(--text-primary)]">
            {enrollment.CourseSection?.Subject?.subject_name ||
              enrollment.CourseSection?.subject_id ||
              "—"}
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            {enrollment.CourseSection?.subject_id}
            {enrollment.CourseSection?.section_code
              ? ` · Section ${enrollment.CourseSection.section_code}`
              : ""}
          </p>
        </div>
      ),
    },
    {
      key: "instructor",
      header: "Instructor",
      render: (enrollment) => enrollment.CourseSection?.Faculty?.name || "To be assigned",
    },
    {
      key: "schedule",
      header: "Schedule & room",
      render: (enrollment) =>
        [enrollment.CourseSection?.schedule_summary, enrollment.CourseSection?.room]
          .filter(Boolean)
          .join(" · ") || "To be announced",
    },
    {
      key: "credits",
      header: "Credits",
      align: "center",
      render: (enrollment) => enrollment.CourseSection?.Subject?.credit ?? "—",
    },
  ];

  return (
    <div className="ui-page space-y-4">
      {/* Identity + academic context -------------------------------------- */}
      <section className="ui-card ui-card-pad">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="ui-badge ui-badge-info">
                <ShieldCheck size={12} aria-hidden="true" />
                Student
                {department?.department_name ? ` · ${department.department_name}` : ""}
              </span>
              {student?.academic_status && <StatusBadge status={student.academic_status} />}
              {activeSemester && (
                <span className="ui-badge ui-badge-neutral">
                  <Calendar size={12} aria-hidden="true" />
                  {activeSemester.academic_year} · {activeSemester.term}
                </span>
              )}
            </div>

            <h1 className="ui-page-title">Welcome, {student?.name || "Student"}</h1>
            <p className="ui-page-subtitle">
              {student?.student_id || "Enrollment number unavailable"}
              {department?.College?.college_name ? ` · ${department.College.college_name}` : ""}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link to="CourseRegistrationStudent" className="ui-btn ui-btn-primary">
              <BookOpen size={15} aria-hidden="true" /> Course registration
            </Link>
            <Link to="ManageProfileStudent" className="ui-btn ui-btn-secondary">
              <User size={15} aria-hidden="true" /> My profile
            </Link>
          </div>
        </div>
      </section>

      {/* KPIs -------------------------------------------------------------- */}
      <section aria-label="Academic summary">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {kpis.map((kpi) => {
            const Icon = kpi.icon;
            return (
              <Link key={kpi.label} to={kpi.to} className="ui-kpi group">
                <div>
                  <p className="ui-kpi-label">{kpi.label}</p>
                  <p className="ui-kpi-value">{kpi.value}</p>
                  <p className="mt-1 text-xs text-[var(--brand-600)] group-hover:underline">
                    {kpi.hint} →
                  </p>
                </div>
                <span
                  aria-hidden="true"
                  className="rounded-md border border-[var(--border-color)] bg-[var(--bg-secondary)] p-2 text-[var(--text-muted)]"
                >
                  <Icon size={18} />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Courses + grades -------------------------------------------------- */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="lg:col-span-2">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="ui-card-title flex items-center gap-2">
              <GraduationCap size={15} aria-hidden="true" />
              Registered courses ({enrollments.length})
            </h2>
            <Link to="MyScheduleStudent" className="ui-link text-xs">
              Full timetable →
            </Link>
          </div>

          <DataTable
            columns={courseColumns}
            rows={enrollments}
            rowKey={(enrollment) => enrollment.enrollment_id}
            caption="Registered courses"
            emptyTitle="No active registrations"
            emptyDescription="You have no course registrations for the current semester. Browse open sections to register while the registration window is open."
            emptyAction={
              <Link to="CourseRegistrationStudent" className="ui-btn ui-btn-primary ui-btn-sm">
                Browse open sections
              </Link>
            }
            renderMobileCard={(enrollment) => (
              <div className="space-y-1">
                <p className="font-medium text-[var(--text-primary)]">
                  {enrollment.CourseSection?.Subject?.subject_name ||
                    enrollment.CourseSection?.subject_id}
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  {enrollment.CourseSection?.Faculty?.name || "Instructor TBA"} ·{" "}
                  {enrollment.CourseSection?.Subject?.credit ?? "—"} credits
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  {enrollment.CourseSection?.schedule_summary || "Schedule TBA"}
                </p>
              </div>
            )}
          />
        </section>

        <section>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="ui-card-title">Recent grades</h2>
            <Link to="AcademicTranscriptStudent" className="ui-link text-xs">
              Transcript →
            </Link>
          </div>

          <div className="ui-card">
            {recentGrades.length === 0 ? (
              <EmptyState
                title="No grades posted"
                description="Final course grades appear here after your instructor publishes them."
              />
            ) : (
              <ul className="divide-y divide-[var(--border-color)]">
                {recentGrades.map((grade) => (
                  <li
                    key={grade.id || `${grade.subject_id}-${grade.grade}`}
                    className="flex items-center justify-between gap-2 px-4 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                        {grade.Subject?.subject_name || grade.subject_id || "—"}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {grade.percentage != null ? `${grade.percentage}%` : "Evaluated"}
                      </p>
                    </div>
                    <span className="ui-badge ui-badge-neutral font-bold">
                      {grade.grade || "—"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};

export default StudentPanelDashboard;
