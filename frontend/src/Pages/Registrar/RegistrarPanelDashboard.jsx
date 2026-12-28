import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import api from "../../api/axios";
import { useToast } from "../../context/ToastContext";
import { useConfirm } from "../../context/ConfirmContext";
import HierarchyNavigator from "../../Components/HierarchyNavigator";
import InstitutionalHierarchyTree from "../../Components/InstitutionalHierarchyTree";
import {
  Building2,
  GraduationCap,
  Layers,
  BookOpen,
  ShieldCheck,
  Search,
  CalendarDays,
  Award,
  PlusCircle,
  Users,
  Trash2,
  X,
} from "lucide-react";
import { getApiErrorMessage } from "../../utils/apiError.js";

const RegistrarPanelDashboard = ({ forcedScopeMode = null }) => {
  const [searchParams] = useSearchParams();
  const [overview, setOverview] = useState(null);
  const [colleges, setColleges] = useState([]);
  const [semesters, setSemesters] = useState([]);
  const [selectedYear, setSelectedYear] = useState("");
  const [selectedSemesterId, setSelectedSemesterId] = useState("");
  const [academicRecords, setAcademicRecords] = useState([]);
  const activeTab = searchParams.get("tab") || "overview";

  const [collegeFilter, setCollegeFilter] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Student admission form state
  const [showAdmitForm, setShowAdmitForm] = useState(false);
  const [admitForm, setAdmitForm] = useState({
    student_id: "",
    name: "",
    email: "",
    department_id: "",
    gender: "Female",
    year_of_study: "FY",
  });

  // Enrollment form state
  const [enrollForm, setEnrollForm] = useState({ student_id: "", section_id: "" });
  const [submitting, setSubmitting] = useState(false);

  // Modals (Roster & Student Academic Summary)
  const [rosterModal, setRosterModal] = useState(null);
  const [summaryModal, setSummaryModal] = useState(null);

  const { showToast } = useToast();
  const { showConfirm } = useConfirm();

  const loadData = async (nextCollege = collegeFilter) => {
    setLoading(true);
    setError("");
    try {
      const ovUrl = nextCollege
        ? `/api/registrar/overview?college_id=${encodeURIComponent(nextCollege)}`
        : "/api/registrar/overview";
      const recUrl = nextCollege
        ? `/api/registrar/academic-records?college_id=${encodeURIComponent(nextCollege)}`
        : "/api/registrar/academic-records";

      const [ovRes, recRes, colRes, semRes] = await Promise.all([
        api.get(ovUrl),
        api.get(recUrl),
        api.get("/api/colleges").catch(() => ({ data: { data: [] } })),
        api.get("/api/semesters").catch(() => ({ data: { data: [] } })),
      ]);

      setOverview(ovRes.data);
      setAcademicRecords(recRes.data?.data || []);
      setColleges(colRes.data?.data || []);
      const semList = semRes.data?.data || [];
      setSemesters(semList);
      const activeSem = ovRes.data?.summary?.active_semester || semList.find((s) => s.is_active) || semList[0];
      if (activeSem) {
        setSelectedYear((prev) => prev || activeSem.academic_year);
        setSelectedSemesterId((prev) => prev || activeSem.semester_id);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load registrar workspace"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData("");
  }, []);

  const isCentral = forcedScopeMode
    ? forcedScopeMode === "CENTRAL"
    : overview?.scope?.scope_type === "CENTRAL";

  const handleCollegeChange = (nextCollegeId) => {
    setCollegeFilter(nextCollegeId);
    setDeptFilter("");
    loadData(nextCollegeId);
  };

  const filteredStudents = useMemo(() => {
    const list = overview?.students || [];
    const q = search.trim().toLowerCase();
    return list.filter((s) => {
      const matchesDept = !deptFilter || s.department_id === deptFilter;
      const matchesQuery =
        !q ||
        s.student_id?.toLowerCase().includes(q) ||
        s.name?.toLowerCase().includes(q) ||
        s.email?.toLowerCase().includes(q);
      return matchesDept && matchesQuery;
    });
  }, [overview, search, deptFilter]);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return academicRecords.filter((r) => {
      const matchesDept = !deptFilter || r.department_id === deptFilter;
      const matchesQuery =
        !q || r.student_id?.toLowerCase().includes(q) || r.name?.toLowerCase().includes(q);
      return matchesDept && matchesQuery;
    });
  }, [academicRecords, search, deptFilter]);

  const handleAdmitStudent = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post("/api/registrar/students", admitForm);
      showToast(`Admitted student ${admitForm.name} (${admitForm.student_id})`);
      setAdmitForm({ student_id: "", name: "", email: "", department_id: "", gender: "Female", year_of_study: "FY" });
      setShowAdmitForm(false);
      loadData(collegeFilter);
    } catch (err) {
      showToast(getApiErrorMessage(err, "Failed to admit student"), "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleStandingChange = (student, nextStatus) => {
    if (nextStatus === student.academic_status) return;
    showConfirm({
      title: "Update Academic Standing",
      message: `Change ${student.name} (${student.student_id}) standing from ${student.academic_status} to ${nextStatus}?`,
      onConfirm: async () => {
        try {
          await api.patch(`/api/registrar/students/${student.student_id}/status`, {
            academic_status: nextStatus,
          });
          showToast(`${student.student_id} standing updated to ${nextStatus}`);
          loadData(collegeFilter);
        } catch (err) {
          showToast(getApiErrorMessage(err, "Failed to update standing"), "error");
        }
      },
    });
  };

  const handleEnrollStudent = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post("/api/registrar/enrollments", enrollForm);
      showToast("Student enrolled successfully");
      setEnrollForm({ student_id: "", section_id: "" });
      loadData(collegeFilter);
    } catch (err) {
      showToast(getApiErrorMessage(err, "Enrollment failed"), "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleEnrollmentStatusChange = (enr, nextStatus) => {
    if (nextStatus === enr.status) return;
    showConfirm({
      title: "Update Registration Status",
      message: `Change ${enr.Student?.name}'s registration in ${enr.CourseSection?.Subject?.subject_name} to ${nextStatus}?`,
      onConfirm: async () => {
        try {
          await api.patch(`/api/registrar/enrollments/${enr.enrollment_id}`, { status: nextStatus });
          showToast(`Enrollment updated to ${nextStatus}`);
          loadData(collegeFilter);
        } catch (err) {
          showToast(getApiErrorMessage(err, "Failed to update enrollment"), "error");
        }
      },
    });
  };

  const handleDropEnrollment = (enr) => {
    showConfirm({
      title: "Drop Student Enrollment",
      message: `Drop ${enr.Student?.name} from ${enr.CourseSection?.Subject?.subject_name} and restore the seat?`,
      onConfirm: async () => {
        try {
          await api.delete(`/api/registrar/enrollments/${enr.enrollment_id}`);
          showToast("Enrollment dropped and seat restored");
          loadData(collegeFilter);
        } catch (err) {
          showToast(getApiErrorMessage(err, "Failed to drop enrollment"), "error");
        }
      },
    });
  };

  const openRoster = async (sec) => {
    try {
      const res = await api.get(`/api/registrar/sections/${sec.section_id}/roster`);
      setRosterModal(res.data);
    } catch {
      showToast("Failed to load section roster", "error");
    }
  };

  const openStudentSummary = async (studentId) => {
    try {
      const res = await api.get(`/api/registrar/students/${studentId}/academic-summary`);
      setSummaryModal(res.data);
    } catch (err) {
      showToast(getApiErrorMessage(err, "Failed to load academic summary"), "error");
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-sm text-[var(--text-muted)]">Loading registrar workspace...</div>;
  }

  if (error) {
    return (
      <div role="alert" className="m-6 p-4 rounded-xl bg-red-50 text-red-700 text-sm flex justify-between">
        <span>{error}</span>
        <button onClick={() => loadData(collegeFilter)} className="underline text-xs font-semibold">
          Retry
        </button>
      </div>
    );
  }

  if (forcedScopeMode === "CENTRAL" && overview && overview?.scope?.scope_type !== "CENTRAL") {
    return (
      <div role="alert" className="m-6 p-5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
        <p className="font-semibold">403 Forbidden · Central Registrar Scope Required</p>
        <p className="mt-1 text-xs">
          Your account is scoped to {overview?.scope?.college_name || overview?.scope?.college_id || "your assigned college"}. Use the College Registrar dashboard.
        </p>
      </div>
    );
  }

  const scopeLabel = isCentral
    ? "Central Registrar · University-Wide Scope"
    : `College Registrar · ${overview?.scope?.college_name || overview?.scope?.college_id || "Scoped"}`;

  const activeSem = overview?.summary?.active_semester;

  const cards = [
    { label: "Departments", value: overview?.summary?.departments_count || 0, icon: Building2 },
    { label: "Students", value: overview?.summary?.students_count || 0, icon: GraduationCap },
    { label: "Course Sections", value: overview?.summary?.sections_count || 0, icon: Layers },
    { label: "Active Enrollments", value: overview?.summary?.active_enrollments_count || 0, icon: BookOpen },
  ];

  const viewMeta = {
    overview: {
      title: "Registrar Overview",
      desc: "Summary of departments, students, course sections, and active enrollments in your scope.",
      countLabel: `${overview?.summary?.students_count || 0} Students · ${overview?.summary?.sections_count || 0} Sections`,
    },
    students: {
      title: "Students & Academic Standing",
      desc: "Admit students, search profiles, and manage enrollment status within your authorized scope.",
      countLabel: `${filteredStudents.length} Students`,
    },
    registrations: {
      title: "Registrations & Section Rosters",
      desc: "Enroll students atomically, monitor section capacities, and inspect class rosters.",
      countLabel: `${overview?.sections?.length || 0} Sections · ${overview?.enrollments?.length || 0} Enrollments`,
    },
    records: {
      title: "Grades, Attendance & GPA Records",
      desc: "Verify student attendance percentages and semester/cumulative GPA records.",
      countLabel: `${filteredRecords.length} Academic Records`,
    },
    colleges: {
      title: "Colleges, Departments & Active Term",
      desc: "Inspect authorized colleges, departments, and the active academic term.",
      countLabel: `${overview?.departments?.length || 0} Departments`,
    },
  }[activeTab] || {
    title: "Registrar Overview",
    desc: "Summary of departments, students, course sections, and active enrollments in your scope.",
    countLabel: "",
  };

  return (
    <div className="p-4 sm:p-6 md:p-8 max-w-7xl mx-auto space-y-6">
      {/* Scope, Count & Active Term Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)]">{viewMeta.title}</h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)]">{viewMeta.desc}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {viewMeta.countLabel && (
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200">
              {viewMeta.countLabel}
            </span>
          )}
          {activeSem && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
              <CalendarDays className="w-3.5 h-3.5" />
              Active: {activeSem.academic_year} ({activeSem.term})
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300">
            <ShieldCheck className="w-3.5 h-3.5" />
            {scopeLabel}
          </span>
        </div>
      </div>

      {/* Hierarchical Temporal + Scope Navigator */}
      {semesters.length > 0 && (
        <HierarchyNavigator
          years={Array.from(new Set(semesters.map((s) => s.academic_year).filter(Boolean))).sort().reverse()}
          selectedYear={selectedYear}
          onYearChange={(yr) => {
            setSelectedYear(yr);
            const firstSem = semesters.find((s) => s.academic_year === yr);
            if (firstSem) setSelectedSemesterId(firstSem.semester_id);
          }}
          semesters={semesters.filter((s) => !selectedYear || s.academic_year === selectedYear)}
          selectedSemesterId={selectedSemesterId}
          onSemesterChange={setSelectedSemesterId}
          lockedCollegeLabel={
            !isCentral
              ? overview?.scope?.college_name || overview?.scope?.college_id || "Assigned College"
              : null
          }
        />
      )}

      {/* KPI Cards + Live Hierarchy (Overview only) */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {cards.map((c) => {
              const Icon = c.icon;
              return (
                <div
                  key={c.label}
                  className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl p-5 shadow-sm flex items-center justify-between"
                >
                  <div>
                    <p className="text-xs font-medium text-[var(--text-muted)] uppercase">{c.label}</p>
                    <p className="text-2xl font-bold text-[var(--text-primary)] mt-1">{c.value}</p>
                  </div>
                  <Icon className="w-7 h-7 text-indigo-500 opacity-80" />
                </div>
              );
            })}
          </div>
          <InstitutionalHierarchyTree
            scopedCollegeId={isCentral ? null : overview?.scope?.college_id || null}
          />
        </div>
      )}

      {/* Cascading Filters (College -> Department + Search) */}
      {(activeTab === "students" || activeTab === "records") && (
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-[var(--text-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by Student ID, name, or email..."
              aria-label="Search students"
              className="w-full pl-9 pr-4 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm text-[var(--text-primary)]"
            />
          </div>
          {isCentral && (
            <select
              value={collegeFilter}
              onChange={(e) => handleCollegeChange(e.target.value)}
              aria-label="Filter by college"
              className="px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm text-[var(--text-primary)]"
            >
              <option value="">All Colleges</option>
              {colleges.map((c) => (
                <option key={c.college_id} value={c.college_id}>
                  {c.college_name} ({c.college_id})
                </option>
              ))}
            </select>
          )}
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            aria-label="Filter by department"
            className="px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm text-[var(--text-primary)]"
          >
            <option value="">All Departments</option>
            {(overview?.departments || []).map((d) => (
              <option key={d.department_id} value={d.department_id}>
                {d.department_name} ({d.department_id})
              </option>
            ))}
          </select>
          {(search || deptFilter || collegeFilter) && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setDeptFilter("");
                if (collegeFilter) handleCollegeChange("");
              }}
              className="text-xs text-indigo-600 hover:underline font-medium"
            >
              Reset Filters
            </button>
          )}
          {activeTab === "students" && (
            <button
              type="button"
              onClick={() => setShowAdmitForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition"
            >
              <PlusCircle className="w-4 h-4" />
              {showAdmitForm ? "Close Form" : "Admit Student"}
            </button>
          )}
        </div>
      )}

      {/* TAB 1: STUDENTS & STATUS */}
      {activeTab === "students" && (
        <div className="space-y-4">
          {showAdmitForm && (
            <form
              onSubmit={handleAdmitStudent}
              className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl p-5 shadow-sm"
            >
              <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-3">Admit New Student</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Student ID (e.g. STU_HIT_002)"
                  value={admitForm.student_id}
                  onChange={(e) => setAdmitForm({ ...admitForm, student_id: e.target.value })}
                  className="px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-sm text-[var(--text-primary)]"
                />
                <input
                  type="text"
                  required
                  placeholder="Full Name"
                  value={admitForm.name}
                  onChange={(e) => setAdmitForm({ ...admitForm, name: e.target.value })}
                  className="px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-sm text-[var(--text-primary)]"
                />
                <input
                  type="email"
                  required
                  placeholder="Email"
                  value={admitForm.email}
                  onChange={(e) => setAdmitForm({ ...admitForm, email: e.target.value })}
                  className="px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-sm text-[var(--text-primary)]"
                />
                <select
                  required
                  value={admitForm.department_id}
                  onChange={(e) => setAdmitForm({ ...admitForm, department_id: e.target.value })}
                  className="px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-sm text-[var(--text-primary)]"
                >
                  <option value="">-- Select Department --</option>
                  {(overview?.departments || []).map((d) => (
                    <option key={d.department_id} value={d.department_id}>
                      {d.department_name} ({d.department_id})
                    </option>
                  ))}
                </select>
                <select
                  value={admitForm.year_of_study}
                  onChange={(e) => setAdmitForm({ ...admitForm, year_of_study: e.target.value })}
                  className="px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-sm text-[var(--text-primary)]"
                >
                  <option value="FY">First Year (FY)</option>
                  <option value="SY">Second Year (SY)</option>
                  <option value="TY">Third Year (TY)</option>
                  <option value="LY">Final Year (LY)</option>
                </select>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-medium"
                >
                  {submitting ? "Admitting..." : "Save Student"}
                </button>
              </div>
            </form>
          )}

          <div className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl overflow-hidden shadow-sm">
            {filteredStudents.length === 0 ? (
              <div className="p-8 text-center text-sm text-[var(--text-muted)]">
                No students found matching your criteria.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[var(--bg-secondary)] text-[var(--text-muted)] uppercase text-xs">
                    <tr>
                      <th className="px-4 py-3">Student ID</th>
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">Department</th>
                      <th className="px-4 py-3">Academic Standing</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-color)]">
                    {filteredStudents.map((s) => (
                      <tr key={s.student_id}>
                        <td className="px-4 py-3 font-mono text-xs text-[var(--text-primary)]">{s.student_id}</td>
                        <td className="px-4 py-3 font-medium text-[var(--text-primary)]">{s.name}</td>
                        <td className="px-4 py-3 text-[var(--text-muted)]">{s.department_id || "—"}</td>
                        <td className="px-4 py-3">
                          <select
                            aria-label={`Standing for ${s.name}`}
                            value={s.academic_status || "Active"}
                            onChange={(e) => handleStandingChange(s, e.target.value)}
                            className="px-2.5 py-1 rounded-md border border-[var(--border-color)] bg-[var(--bg-secondary)] text-xs font-medium text-[var(--text-primary)]"
                          >
                            <option value="Active">Active</option>
                            <option value="Probation">Probation</option>
                            <option value="Graduated">Graduated</option>
                            <option value="Withdrawn">Withdrawn</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: REGISTRATIONS & ROSTERS */}
      {activeTab === "registrations" && (
        <div className="space-y-6">
          <form
            onSubmit={handleEnrollStudent}
            className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl p-5 shadow-sm"
          >
            <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-3 flex items-center gap-2">
              <PlusCircle className="w-4 h-4 text-indigo-500" /> Register Student in Section
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <select
                required
                value={enrollForm.student_id}
                onChange={(e) => setEnrollForm({ ...enrollForm, student_id: e.target.value })}
                className="px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-sm text-[var(--text-primary)]"
              >
                <option value="">-- Select Student --</option>
                {(overview?.students || []).map((s) => (
                  <option key={s.student_id} value={s.student_id}>
                    {s.name} ({s.student_id})
                  </option>
                ))}
              </select>
              <select
                required
                value={enrollForm.section_id}
                onChange={(e) => setEnrollForm({ ...enrollForm, section_id: e.target.value })}
                className="px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-sm text-[var(--text-primary)]"
              >
                <option value="">-- Select Section --</option>
                {(overview?.sections || []).map((sec) => (
                  <option key={sec.section_id} value={sec.section_id}>
                    {sec.Subject?.subject_id} · {sec.Subject?.subject_name} (Sec {sec.section_code} · {sec.enrolled_count}/{sec.capacity})
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-medium"
              >
                {submitting ? "Enrolling..." : "Enroll Student"}
              </button>
            </div>
          </form>

          <div className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl overflow-hidden shadow-sm">
            <div className="px-5 py-3 bg-[var(--bg-secondary)] border-b border-[var(--border-color)] text-sm font-semibold text-[var(--text-primary)]">
              Section Capacities & Rosters
            </div>
            {!overview?.sections?.length ? (
              <div className="p-8 text-center text-sm text-[var(--text-muted)]">No course sections opened yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[var(--bg-secondary)] text-[var(--text-muted)] uppercase text-xs">
                    <tr>
                      <th className="px-4 py-3">Subject</th>
                      <th className="px-4 py-3">Section</th>
                      <th className="px-4 py-3">Semester</th>
                      <th className="px-4 py-3">Seat Utilization</th>
                      <th className="px-4 py-3 text-right">Roster</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-color)]">
                    {overview.sections.map((sec) => {
                      const pct = Math.min(100, Math.round((sec.enrolled_count / sec.capacity) * 100));
                      return (
                        <tr key={sec.section_id}>
                          <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                            {sec.Subject?.subject_id} — {sec.Subject?.subject_name}
                          </td>
                          <td className="px-4 py-3 text-[var(--text-primary)]">{sec.section_code}</td>
                          <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                            {sec.Semester?.academic_year} ({sec.Semester?.term})
                          </td>
                          <td className="px-4 py-3 w-48">
                            <div className="flex justify-between text-xs text-[var(--text-muted)] mb-1">
                              <span>{sec.enrolled_count} / {sec.capacity}</span>
                              <span>{pct}%</span>
                            </div>
                            <div className="w-full h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                              <div
                                className={`h-full ${pct >= 100 ? "bg-red-500" : "bg-indigo-600"}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => openRoster(sec)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-indigo-50 text-indigo-600 hover:bg-indigo-100 dark:bg-indigo-900/30 dark:text-indigo-300"
                            >
                              <Users className="w-3.5 h-3.5" /> View Roster
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl overflow-hidden shadow-sm">
            <div className="px-5 py-3 bg-[var(--bg-secondary)] border-b border-[var(--border-color)] text-sm font-semibold text-[var(--text-primary)]">
              Course Enrollments
            </div>
            {!overview?.enrollments?.length ? (
              <div className="p-8 text-center text-sm text-[var(--text-muted)]">No student enrollments recorded yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[var(--bg-secondary)] text-[var(--text-muted)] uppercase text-xs">
                    <tr>
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3">Course & Section</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Drop</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-color)]">
                    {overview.enrollments.map((enr) => (
                      <tr key={enr.enrollment_id}>
                        <td className="px-4 py-3 text-[var(--text-primary)]">
                          {enr.Student?.name} <span className="text-xs text-[var(--text-muted)]">({enr.student_id})</span>
                        </td>
                        <td className="px-4 py-3 text-[var(--text-muted)]">
                          {enr.CourseSection?.Subject?.subject_id} — {enr.CourseSection?.Subject?.subject_name} (Sec {enr.CourseSection?.section_code})
                        </td>
                        <td className="px-4 py-3">
                          <select
                            aria-label={`Enrollment status for ${enr.Student?.name}`}
                            value={enr.status}
                            onChange={(e) => handleEnrollmentStatusChange(enr, e.target.value)}
                            className="px-2.5 py-1 rounded-md border border-[var(--border-color)] bg-[var(--bg-secondary)] text-xs font-medium text-[var(--text-primary)]"
                          >
                            <option value="Enrolled">Enrolled</option>
                            <option value="Dropped">Dropped</option>
                            <option value="Completed">Completed</option>
                            <option value="Failed">Failed</option>
                          </select>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {enr.status === "Enrolled" && (
                            <button
                              type="button"
                              onClick={() => handleDropEnrollment(enr)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Drop
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: GRADES & GPA RECORDS */}
      {activeTab === "records" && (
        <div className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl overflow-hidden shadow-sm">
          {filteredRecords.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--text-muted)]">
              No academic records found matching your criteria.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[var(--bg-secondary)] text-[var(--text-muted)] uppercase text-xs">
                  <tr>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Dept</th>
                    <th className="px-4 py-3">Attendance %</th>
                    <th className="px-4 py-3">Latest SGPA / CGPA</th>
                    <th className="px-4 py-3 text-right">Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-color)]">
                  {filteredRecords.map((r) => (
                    <tr key={r.student_id}>
                      <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                        {r.name} <span className="font-mono text-xs text-[var(--text-muted)]">({r.student_id})</span>
                      </td>
                      <td className="px-4 py-3 text-[var(--text-muted)]">{r.department_id || "—"}</td>
                      <td className="px-4 py-3">
                        {r.attendance_pct === null ? (
                          <span className="text-xs text-[var(--text-muted)]">No sessions</span>
                        ) : (
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                              r.attendance_pct < 75
                                ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300"
                                : "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300"
                            }`}
                          >
                            {r.attendance_pct}% ({r.sessions_logged})
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--text-primary)]">
                        {r.latest_cgpa !== null ? (
                          <span className="inline-flex items-center gap-1 font-semibold">
                            <Award className="w-3.5 h-3.5 text-indigo-500" />
                            SGPA {Number(r.latest_sgpa).toFixed(2)} / CGPA {Number(r.latest_cgpa).toFixed(2)}
                          </span>
                        ) : (
                          <span className="text-[var(--text-muted)]">Pending</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openStudentSummary(r.student_id)}
                          className="px-2.5 py-1 rounded-md text-xs font-medium bg-indigo-50 text-indigo-600 hover:bg-indigo-100 dark:bg-indigo-900/30 dark:text-indigo-300"
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: COLLEGES & TERMS */}
      {activeTab === "colleges" && (
        <div className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl overflow-hidden shadow-sm">
          {!overview?.departments?.length ? (
            <div className="p-6 text-sm text-[var(--text-muted)]">No departments in your scope.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[var(--bg-secondary)] text-[var(--text-muted)] uppercase text-xs">
                  <tr>
                    <th className="px-4 py-3">Department ID</th>
                    <th className="px-4 py-3">Department Name</th>
                    <th className="px-4 py-3">College</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-color)]">
                  {overview.departments.map((d) => (
                    <tr key={d.department_id}>
                      <td className="px-4 py-3 font-mono text-xs text-[var(--text-primary)]">{d.department_id}</td>
                      <td className="px-4 py-3 font-medium text-[var(--text-primary)]">{d.department_name}</td>
                      <td className="px-4 py-3 text-[var(--text-muted)]">
                        {d.College ? `${d.College.college_name} (${d.College.college_id})` : d.college_id || "Unassigned"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Section Roster Modal */}
      {rosterModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-xl bg-[var(--card-bg)] border border-[var(--border-color)] p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Roster: {rosterModal.section?.Subject?.subject_name} (Sec {rosterModal.section?.section_code})
              </h2>
              <button onClick={() => setRosterModal(null)} aria-label="Close roster modal" className="p-1 text-[var(--text-muted)]">
                <X className="w-4 h-4" />
              </button>
            </div>
            {!rosterModal.roster?.length ? (
              <p className="text-sm text-[var(--text-muted)]">No students enrolled in this section.</p>
            ) : (
              <ul className="divide-y divide-[var(--border-color)] max-h-72 overflow-y-auto text-sm">
                {rosterModal.roster.map((r) => (
                  <li key={r.enrollment_id} className="py-2 flex justify-between">
                    <span className="text-[var(--text-primary)]">{r.Student?.name} ({r.student_id})</span>
                    <span className="text-xs font-medium text-indigo-600">{r.status}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Student Academic Summary Modal */}
      {summaryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-xl bg-[var(--card-bg)] border border-[var(--border-color)] p-6 shadow-xl space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                {summaryModal.student?.name} ({summaryModal.student?.student_id})
              </h2>
              <button onClick={() => setSummaryModal(null)} aria-label="Close summary modal" className="p-1 text-[var(--text-muted)]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Dept: {summaryModal.student?.department_id} · Standing: {summaryModal.student?.academic_status} · Attendance:{" "}
              {summaryModal.attendance?.attendance_pct !== null ? `${summaryModal.attendance.attendance_pct}%` : "N/A"}
            </p>
            <div className="border-t border-[var(--border-color)] pt-3">
              <p className="text-xs font-semibold text-[var(--text-primary)] mb-2">Enrollments</p>
              {!summaryModal.enrollments?.length ? (
                <p className="text-xs text-[var(--text-muted)]">No enrollments recorded.</p>
              ) : (
                <ul className="space-y-1 text-xs max-h-48 overflow-y-auto">
                  {summaryModal.enrollments.map((e) => (
                    <li key={e.enrollment_id} className="flex justify-between">
                      <span>{e.CourseSection?.Subject?.subject_id} — {e.CourseSection?.Subject?.subject_name}</span>
                      <span className="font-medium text-indigo-600">{e.status}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RegistrarPanelDashboard;
