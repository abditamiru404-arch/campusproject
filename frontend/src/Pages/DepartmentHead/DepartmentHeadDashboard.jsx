import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api from "../../api/axios";
import { useToast } from "../../context/ToastContext";
import { useConfirm } from "../../context/ConfirmContext";
import HierarchyNavigator from "../../Components/HierarchyNavigator";
import {
  Building2,
  BookOpen,
  Layers,
  Users,
  CalendarDays,
  PlusCircle,
  Trash2,
  BarChart2,
  Search,
  GraduationCap,
  ShieldCheck,
} from "lucide-react";
import { getApiErrorMessage } from "../../utils/apiError.js";

const DepartmentHeadDashboard = () => {
  const [searchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") || "overview";

  const [overview, setOverview] = useState(null);
  const [courses, setCourses] = useState([]);
  const [directory, setDirectory] = useState({ faculty: [], students: [] });
  const [progress, setProgress] = useState(null);
  const [semesters, setSemesters] = useState([]);
  const [selectedYear, setSelectedYear] = useState("");
  const [selectedSemesterId, setSelectedSemesterId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [courseForm, setCourseForm] = useState({
    subject_id: "",
    subject_name: "",
    credit: 3,
    semester: 1,
    prerequisite_subject_id: "",
    description: "",
  });

  const [sectionForm, setSectionForm] = useState({
    section_code: "A",
    subject_id: "",
    semester_id: "",
    faculty_id: "",
    room: "",
    schedule_summary: "",
    capacity: 50,
  });

  const { showToast } = useToast();
  const { showConfirm } = useConfirm();

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const [ovRes, coursesRes, dirRes, progRes, semRes] = await Promise.all([
        api.get("/api/department-head/overview"),
        api.get("/api/department-head/courses"),
        api.get("/api/department-head/directory"),
        api.get("/api/department-head/academic-progress"),
        api.get("/api/semesters").catch(() => ({ data: { data: [] } })),
      ]);

      setOverview(ovRes.data);
      setCourses(coursesRes.data?.data || []);
      setDirectory({
        faculty: dirRes.data?.faculty || [],
        students: dirRes.data?.students || [],
      });
      setProgress(progRes.data);
      const semList = semRes.data?.data || [];
      setSemesters(semList);

      const activeSemId = ovRes.data?.active_semester?.semester_id || semList[0]?.semester_id || "";
      const activeYr = ovRes.data?.active_semester?.academic_year || semList[0]?.academic_year || "";
      setSelectedYear((prev) => prev || activeYr);
      setSelectedSemesterId((prev) => prev || activeSemId);
      setSectionForm((prev) => ({
        ...prev,
        semester_id: prev.semester_id || activeSemId,
      }));
    } catch (err) {
      setError(
        getApiErrorMessage(err, "Failed to load Department Head workspace. Verify you are assigned as a Department Head.")
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateCourse = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post("/api/department-head/courses", courseForm);
      showToast(`Course ${courseForm.subject_id.toUpperCase()} created`);
      setCourseForm({
        subject_id: "",
        subject_name: "",
        credit: 3,
        semester: 1,
        prerequisite_subject_id: "",
        description: "",
      });
      loadData();
    } catch (err) {
      showToast(getApiErrorMessage(err, "Failed to create course"), "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateSection = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post("/api/department-head/sections", sectionForm);
      showToast(`Section ${sectionForm.section_code} created for ${sectionForm.subject_id}`);
      setSectionForm((prev) => ({
        ...prev,
        section_code: "A",
        subject_id: "",
        faculty_id: "",
        room: "",
        schedule_summary: "",
        capacity: 50,
      }));
      loadData();
    } catch (err) {
      showToast(getApiErrorMessage(err, "Failed to create section"), "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReassignInstructor = (sec, nextFacultyId) => {
    if (!nextFacultyId || nextFacultyId === sec.faculty_id) return;
    const fac = directory.faculty.find((f) => f.faculty_id === nextFacultyId);
    showConfirm({
      title: "Reassign Section Instructor",
      message: `Assign ${fac?.name || nextFacultyId} to ${sec.Subject?.subject_name} (Section ${sec.section_code})?`,
      onConfirm: async () => {
        try {
          await api.patch(`/api/department-head/sections/${sec.section_id}`, {
            faculty_id: nextFacultyId,
          });
          showToast("Instructor reassigned");
          loadData();
        } catch (err) {
          showToast(getApiErrorMessage(err, "Failed to reassign instructor"), "error");
        }
      },
    });
  };

  const handleDeleteSection = (sec) => {
    showConfirm({
      title: "Delete Course Section",
      message: `Delete ${sec.Subject?.subject_name} (Section ${sec.section_code})? Sections with active enrollments cannot be deleted.`,
      confirmText: "Delete Section",
      onConfirm: async () => {
        try {
          await api.delete(`/api/department-head/sections/${sec.section_id}`);
          showToast("Section deleted");
          loadData();
        } catch (err) {
          showToast(getApiErrorMessage(err, "Failed to delete section"), "error");
        }
      },
    });
  };

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return directory.students;
    return directory.students.filter(
      (s) =>
        s.student_id?.toLowerCase().includes(q) ||
        s.name?.toLowerCase().includes(q) ||
        s.email?.toLowerCase().includes(q)
    );
  }, [directory.students, search]);

  if (loading) {
    return (
      <div className="p-8 text-center text-sm text-[var(--text-muted)]">
        Loading Department Head workspace...
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="m-6 p-4 rounded-xl bg-red-50 text-red-700 text-sm flex justify-between items-center">
        <span>{error}</span>
        <button onClick={loadData} className="underline text-xs font-semibold">
          Retry
        </button>
      </div>
    );
  }

  const dept = overview?.department;
  const activeSem = overview?.active_semester;
  const allDeptSections = overview?.sections || [];
  const years = Array.from(new Set(semesters.map((s) => s.academic_year).filter(Boolean))).sort().reverse();
  const semestersForYear = semesters.filter((s) => !selectedYear || s.academic_year === selectedYear);
  const sections = selectedSemesterId
    ? allDeptSections.filter((s) => String(s.semester_id) === String(selectedSemesterId))
    : allDeptSections;

  const cards = [
    { label: "Department Courses", value: overview?.summary?.courses_count || 0, icon: BookOpen },
    { label: "Term Sections", value: overview?.summary?.sections_count || 0, icon: Layers },
    { label: "Assigned Faculty", value: overview?.summary?.faculty_count || 0, icon: Users },
    {
      label: "Seat Utilization",
      value: `${overview?.summary?.utilization_pct || 0}%`,
      icon: BarChart2,
    },
  ];

  return (
    <div className="p-4 sm:p-6 space-y-6">
      {/* Header & Scope Indicator */}
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
              <ShieldCheck size={14} />
              Department Head · {dept?.department_name || dept?.department_id}
              {dept?.College?.college_name ? ` (${dept.College.college_name})` : ""}
            </span>
            {activeSem && (
              <span className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                <CalendarDays size={13} />
                {activeSem.academic_year} · {activeSem.term}
              </span>
            )}
          </div>
          <h1 className="text-xl font-bold text-[var(--text-primary)]">
            Department Academic Operations
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Manage curriculum courses, term sections, schedules, and instructor assignments within your department.
          </p>
        </div>
        <Link
          to="/faculty/dashboard"
          className="px-3.5 py-2 rounded-lg text-xs font-medium border border-[var(--border-color)] bg-[var(--bg-primary)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] self-start md:self-auto"
        >
          Switch to My Teaching View
        </Link>
      </div>

      {/* Hierarchical Temporal + Locked Department Navigator */}
      {semesters.length > 0 && (
        <HierarchyNavigator
          years={years}
          selectedYear={selectedYear}
          onYearChange={(yr) => {
            setSelectedYear(yr);
            const firstSem = semesters.find((s) => s.academic_year === yr);
            if (firstSem) setSelectedSemesterId(firstSem.semester_id);
          }}
          semesters={semestersForYear}
          selectedSemesterId={selectedSemesterId}
          onSemesterChange={setSelectedSemesterId}
          lockedCollegeLabel={dept?.College?.college_name || dept?.college_id || null}
          lockedDepartmentLabel={dept?.department_name || dept?.department_id}
        />
      )}

      {/* Overview Tab */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {cards.map((c) => {
              const Icon = c.icon;
              return (
                <div
                  key={c.label}
                  className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl p-4 flex items-center justify-between"
                >
                  <div>
                    <p className="text-xs text-[var(--text-muted)]">{c.label}</p>
                    <p className="text-2xl font-bold text-[var(--text-primary)] mt-1">{c.value}</p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-indigo-50 text-indigo-600">
                    <Icon size={20} />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl overflow-x-auto">
            <div className="px-4 py-3 border-b border-[var(--border-color)] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Active Department Sections ({sections.length})
              </h2>
              <Link to="?tab=sections" className="text-xs text-blue-600 hover:underline">
                Manage Sections →
              </Link>
            </div>
            {sections.length === 0 ? (
              <div className="p-6 text-center text-sm text-[var(--text-muted)]">
                No sections scheduled for this department yet.
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-[var(--bg-primary)] text-xs text-[var(--text-muted)]">
                  <tr>
                    <th className="text-left px-4 py-2.5">Course</th>
                    <th className="text-left px-4 py-2.5">Section</th>
                    <th className="text-left px-4 py-2.5">Instructor</th>
                    <th className="text-left px-4 py-2.5">Schedule / Room</th>
                    <th className="text-right px-4 py-2.5">Capacity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-color)]">
                  {sections.map((sec) => (
                    <tr key={sec.section_id}>
                      <td className="px-4 py-2.5 font-medium text-[var(--text-primary)]">
                        {sec.Subject?.subject_name} ({sec.subject_id})
                      </td>
                      <td className="px-4 py-2.5">Section {sec.section_code}</td>
                      <td className="px-4 py-2.5">{sec.Faculty?.name || "Unassigned"}</td>
                      <td className="px-4 py-2.5 text-xs text-[var(--text-muted)]">
                        {sec.schedule_summary || "TBA"} {sec.room ? `· ${sec.room}` : ""}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {sec.enrolled_count} / {sec.capacity}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Courses Tab */}
      {activeTab === "courses" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleCreateCourse}
            className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl p-5 space-y-3 h-fit"
          >
            <h2 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
              <PlusCircle size={16} /> Add Department Course
            </h2>
            <div>
              <label className="block text-xs font-medium mb-1">Course Code</label>
              <input
                required
                value={courseForm.subject_id}
                onChange={(e) => setCourseForm({ ...courseForm, subject_id: e.target.value })}
                placeholder="e.g. ECEG5162"
                className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Course Title</label>
              <input
                required
                value={courseForm.subject_name}
                onChange={(e) => setCourseForm({ ...courseForm, subject_name: e.target.value })}
                placeholder="e.g. Database Systems"
                className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Credits</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  required
                  value={courseForm.credit}
                  onChange={(e) => setCourseForm({ ...courseForm, credit: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Recommended Sem</label>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={courseForm.semester}
                  onChange={(e) => setCourseForm({ ...courseForm, semester: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Prerequisite Course (Optional)</label>
              <select
                value={courseForm.prerequisite_subject_id}
                onChange={(e) => setCourseForm({ ...courseForm, prerequisite_subject_id: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)]"
              >
                <option value="">None</option>
                {courses.map((c) => (
                  <option key={c.subject_id} value={c.subject_id}>
                    {c.subject_id} — {c.subject_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Description</label>
              <textarea
                rows={2}
                value={courseForm.description}
                onChange={(e) => setCourseForm({ ...courseForm, description: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)]"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
            >
              {submitting ? "Saving..." : "Create Course"}
            </button>
          </form>

          <div className="lg:col-span-2 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl overflow-x-auto">
            <div className="px-4 py-3 border-b border-[var(--border-color)]">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Department Course Catalog ({courses.length})
              </h2>
            </div>
            {courses.length === 0 ? (
              <div className="p-8 text-center text-sm text-[var(--text-muted)]">
                No courses registered in this department yet.
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-[var(--bg-primary)] text-xs text-[var(--text-muted)]">
                  <tr>
                    <th className="text-left px-4 py-2.5">Code</th>
                    <th className="text-left px-4 py-2.5">Title</th>
                    <th className="text-center px-4 py-2.5">Credits</th>
                    <th className="text-center px-4 py-2.5">Sem</th>
                    <th className="text-left px-4 py-2.5">Prerequisites</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-color)]">
                  {courses.map((c) => (
                    <tr key={c.subject_id}>
                      <td className="px-4 py-2.5 font-semibold">{c.subject_id}</td>
                      <td className="px-4 py-2.5">{c.subject_name}</td>
                      <td className="px-4 py-2.5 text-center">{c.credit}</td>
                      <td className="px-4 py-2.5 text-center">{c.semester || "-"}</td>
                      <td className="px-4 py-2.5 text-xs text-[var(--text-muted)]">
                        {c.prerequisites?.length ? c.prerequisites.join(", ") : "None"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Sections & Scheduling Tab */}
      {activeTab === "sections" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleCreateSection}
            className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl p-5 space-y-3 h-fit"
          >
            <h2 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
              <PlusCircle size={16} /> Schedule New Section
            </h2>
            <div>
              <label className="block text-xs font-medium mb-1">Course</label>
              <select
                required
                value={sectionForm.subject_id}
                onChange={(e) => setSectionForm({ ...sectionForm, subject_id: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)]"
              >
                <option value="">Select course...</option>
                {courses.map((c) => (
                  <option key={c.subject_id} value={c.subject_id}>
                    {c.subject_id} — {c.subject_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Academic Term</label>
              <select
                required
                value={sectionForm.semester_id}
                onChange={(e) => setSectionForm({ ...sectionForm, semester_id: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)]"
              >
                <option value="">Select term...</option>
                {semesters.map((s) => (
                  <option key={s.semester_id} value={s.semester_id}>
                    {s.academic_year} · {s.term} {s.is_active ? "(Active)" : ""}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Assign Department Instructor</label>
              <select
                required
                value={sectionForm.faculty_id}
                onChange={(e) => setSectionForm({ ...sectionForm, faculty_id: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)]"
              >
                <option value="">Select instructor...</option>
                {directory.faculty.map((f) => (
                  <option key={f.faculty_id} value={f.faculty_id}>
                    {f.name} ({f.faculty_id})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Section Code</label>
                <input
                  required
                  value={sectionForm.section_code}
                  onChange={(e) => setSectionForm({ ...sectionForm, section_code: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Capacity</label>
                <input
                  type="number"
                  min={1}
                  max={300}
                  required
                  value={sectionForm.capacity}
                  onChange={(e) => setSectionForm({ ...sectionForm, capacity: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Schedule Summary</label>
              <input
                value={sectionForm.schedule_summary}
                onChange={(e) => setSectionForm({ ...sectionForm, schedule_summary: e.target.value })}
                placeholder="e.g. Mon/Wed 08:30-10:00"
                className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Room Location</label>
              <input
                value={sectionForm.room}
                onChange={(e) => setSectionForm({ ...sectionForm, room: e.target.value })}
                placeholder="e.g. HIT-B2-204"
                className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)]"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
            >
              {submitting ? "Creating..." : "Create Section"}
            </button>
          </form>

          <div className="lg:col-span-2 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl overflow-x-auto">
            <div className="px-4 py-3 border-b border-[var(--border-color)]">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Department Class Sections ({sections.length})
              </h2>
            </div>
            {sections.length === 0 ? (
              <div className="p-8 text-center text-sm text-[var(--text-muted)]">
                No sections found for your department.
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-[var(--bg-primary)] text-xs text-[var(--text-muted)]">
                  <tr>
                    <th className="text-left px-4 py-2.5">Course & Section</th>
                    <th className="text-left px-4 py-2.5">Instructor Assignment</th>
                    <th className="text-left px-4 py-2.5">Schedule & Room</th>
                    <th className="text-right px-4 py-2.5">Seats</th>
                    <th className="text-right px-4 py-2.5">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-color)]">
                  {sections.map((sec) => (
                    <tr key={sec.section_id}>
                      <td className="px-4 py-2.5">
                        <div className="font-medium">{sec.Subject?.subject_name}</div>
                        <div className="text-xs text-[var(--text-muted)]">
                          {sec.subject_id} · Section {sec.section_code}
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <select
                          aria-label={`Instructor for ${sec.subject_id} ${sec.section_code}`}
                          value={sec.faculty_id}
                          onChange={(e) => handleReassignInstructor(sec, e.target.value)}
                          className="text-xs px-2 py-1.5 rounded border border-[var(--border-color)] bg-[var(--bg-primary)]"
                        >
                          {directory.faculty.map((f) => (
                            <option key={f.faculty_id} value={f.faculty_id}>
                              {f.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-2.5 text-xs text-[var(--text-muted)]">
                        <div>{sec.schedule_summary || "TBA"}</div>
                        <div>{sec.room || "Room TBA"}</div>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {sec.enrolled_count}/{sec.capacity}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          onClick={() => handleDeleteSection(sec)}
                          title="Delete section"
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded"
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Directory Tab */}
      {activeTab === "directory" && (
        <div className="space-y-6">
          <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl p-4 flex flex-col sm:flex-row gap-3 items-center justify-between">
            <div className="relative w-full sm:w-80">
              <Search size={15} className="absolute left-3 top-2.5 text-[var(--text-muted)]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search department students..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)]"
              />
            </div>
            {search && (
              <button onClick={() => setSearch("")} className="text-xs text-blue-600 hover:underline">
                Reset Search
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl overflow-x-auto">
              <div className="px-4 py-3 border-b border-[var(--border-color)] flex items-center gap-2">
                <Users size={16} />
                <h2 className="text-sm font-semibold">Department Faculty ({directory.faculty.length})</h2>
              </div>
              <table className="w-full text-sm">
                <thead className="bg-[var(--bg-primary)] text-xs text-[var(--text-muted)]">
                  <tr>
                    <th className="text-left px-4 py-2">Name</th>
                    <th className="text-left px-4 py-2">Email</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-color)]">
                  {directory.faculty.map((f) => (
                    <tr key={f.faculty_id}>
                      <td className="px-4 py-2 font-medium">{f.name}</td>
                      <td className="px-4 py-2 text-xs text-[var(--text-muted)]">{f.email}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl overflow-x-auto">
              <div className="px-4 py-3 border-b border-[var(--border-color)] flex items-center gap-2">
                <GraduationCap size={16} />
                <h2 className="text-sm font-semibold">Department Students ({filteredStudents.length})</h2>
              </div>
              <table className="w-full text-sm">
                <thead className="bg-[var(--bg-primary)] text-xs text-[var(--text-muted)]">
                  <tr>
                    <th className="text-left px-4 py-2">Student</th>
                    <th className="text-left px-4 py-2">Year</th>
                    <th className="text-left px-4 py-2">Standing</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-color)]">
                  {filteredStudents.map((s) => (
                    <tr key={s.student_id}>
                      <td className="px-4 py-2">
                        <div className="font-medium">{s.name}</div>
                        <div className="text-xs text-[var(--text-muted)]">{s.student_id}</div>
                      </td>
                      <td className="px-4 py-2 text-xs">{s.year_of_study}</td>
                      <td className="px-4 py-2 text-xs capitalize">{s.academic_status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Academic Progress Tab */}
      {activeTab === "progress" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl p-5">
            <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-2">
              Department Attendance Summary
            </h2>
            <p className="text-3xl font-bold text-emerald-600">
              {progress?.attendance_summary?.present_pct ?? 0}%
            </p>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              Based on {progress?.attendance_summary?.total_records ?? 0} logged attendance records across department courses.
            </p>
          </div>

          <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl p-5">
            <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-3">
              Grade Distribution Summary
            </h2>
            {Object.keys(progress?.grade_distribution || {}).length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">No finalized course grades recorded yet.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {Object.entries(progress.grade_distribution).map(([grade, count]) => (
                  <span
                    key={grade}
                    className="px-3 py-1.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-color)] text-xs font-medium"
                  >
                    Grade {grade}: <strong>{count}</strong>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default DepartmentHeadDashboard;
