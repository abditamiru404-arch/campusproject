import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api from "../../api/axios";
import { getUser } from "../../utils/auth";
import { useToast } from "../../context/ToastContext";
import { useConfirm } from "../../context/ConfirmContext";
import HierarchyNavigator from "../../Components/HierarchyNavigator";
import {
  Users,
  FileCheck,
  Award,
  BarChart2,
  PlusCircle,
  Trash2,
  Lock,
  Building2,
  ShieldCheck,
} from "lucide-react";
import { getApiErrorMessage } from "../../utils/apiError.js";

const FacultyPanelDashboard = () => {
  const user = getUser();
  const [searchParams] = useSearchParams();
  const scopeFilter = searchParams.get("scope") || "all"; // "all" | "past"
  const urlTab = searchParams.get("tab") || "roster";
  const { showToast } = useToast();
  const { showConfirm } = useConfirm();

  const [allSections, setAllSections] = useState([]);
  const [selectedYear, setSelectedYear] = useState("");
  const [selectedSemesterId, setSelectedSemesterId] = useState("");
  const [selectedSectionId, setSelectedSectionId] = useState("");
  const [subTab, setSubTab] = useState(urlTab); // roster | attendance | marks | summary

  useEffect(() => {
    setSubTab(urlTab);
  }, [urlTab]);

  const [workspace, setWorkspace] = useState(null);
  const [loadingHierarchy, setLoadingHierarchy] = useState(true);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [error, setError] = useState("");

  // Custom assessment creation state
  const [assessmentForm, setAssessmentForm] = useState({
    title: "",
    max_score: 20,
    weight_percentage: 20,
  });
  const [selectedAssessmentId, setSelectedAssessmentId] = useState("");
  const [markDrafts, setMarkDrafts] = useState({});

  // Attendance state
  const [sessionDate, setSessionDate] = useState(new Date().toISOString().slice(0, 10));
  const [attendanceDrafts, setAttendanceDrafts] = useState({});
  const [saving, setSaving] = useState(false);

  const loadHierarchy = async () => {
    setLoadingHierarchy(true);
    setError("");
    try {
      const res = await api.get("/api/teacher/hierarchy");
      const list = res.data?.sections || [];
      setAllSections(list);

      if (list.length > 0) {
        const activeSec = list.find((s) => s.Semester?.is_active) || list[0];
        setSelectedYear(activeSec.Semester?.academic_year || "");
        setSelectedSemesterId(activeSec.semester_id);
        setSelectedSectionId(activeSec.section_id);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load teaching hierarchy"));
    } finally {
      setLoadingHierarchy(false);
    }
  };

  useEffect(() => {
    loadHierarchy();
  }, []);

  const visibleSections = useMemo(() => {
    if (scopeFilter === "past") {
      return allSections.filter((s) => s.Semester && !s.Semester.is_active);
    }
    return allSections;
  }, [allSections, scopeFilter]);

  useEffect(() => {
    if (visibleSections.length === 0) {
      setSelectedYear("");
      setSelectedSemesterId("");
      setSelectedSectionId("");
      return;
    }
    const stillValid = visibleSections.some((s) => String(s.section_id) === String(selectedSectionId));
    if (!stillValid) {
      const preferred = visibleSections.find((s) => s.Semester?.is_active) || visibleSections[0];
      setSelectedYear(preferred.Semester?.academic_year || "");
      setSelectedSemesterId(preferred.semester_id);
      setSelectedSectionId(preferred.section_id);
    }
  }, [visibleSections, scopeFilter]);

  const years = useMemo(() => {
    const set = new Set(visibleSections.map((s) => s.Semester?.academic_year).filter(Boolean));
    return Array.from(set).sort().reverse();
  }, [visibleSections]);

  const semestersForYear = useMemo(() => {
    const map = new Map();
    for (const s of visibleSections) {
      if (s.Semester && (!selectedYear || s.Semester.academic_year === selectedYear)) {
        map.set(s.semester_id, s.Semester);
      }
    }
    return Array.from(map.values());
  }, [visibleSections, selectedYear]);

  const sectionsForSemester = useMemo(() => {
    return visibleSections.filter((s) => String(s.semester_id) === String(selectedSemesterId));
  }, [visibleSections, selectedSemesterId]);

  const handleYearChange = (yr) => {
    setSelectedYear(yr);
    const matchingSem = visibleSections.find((s) => s.Semester?.academic_year === yr);
    if (matchingSem) {
      setSelectedSemesterId(matchingSem.semester_id);
      setSelectedSectionId(matchingSem.section_id);
    }
  };

  const handleSemesterChange = (semId) => {
    setSelectedSemesterId(semId);
    const firstSec = visibleSections.find((s) => String(s.semester_id) === String(semId));
    setSelectedSectionId(firstSec ? firstSec.section_id : "");
  };

  const loadSectionWorkspace = async (secId) => {
    if (!secId) {
      setWorkspace(null);
      return;
    }
    setLoadingWorkspace(true);
    try {
      const res = await api.get(`/api/teacher/sections/${secId}/workspace`);
      const data = res.data;
      setWorkspace(data);

      const assessments = data.assessments || [];
      const defaultAssessment = assessments[0]?.assessment_id || "";
      setSelectedAssessmentId((prev) =>
        assessments.some((a) => String(a.assessment_id) === String(prev)) ? prev : defaultAssessment
      );

      const nextAtt = {};
      for (const enr of data.roster || []) {
        const existingAtt = (data.attendance || []).find(
          (a) => a.student_id === enr.student_id && a.date === sessionDate
        );
        nextAtt[enr.student_id] = existingAtt?.status || "Present";
      }
      setAttendanceDrafts(nextAtt);
    } catch (err) {
      showToast(getApiErrorMessage(err, "Failed to load section workspace"), "error");
    } finally {
      setLoadingWorkspace(false);
    }
  };

  useEffect(() => {
    if (selectedSectionId) {
      loadSectionWorkspace(selectedSectionId);
    }
  }, [selectedSectionId]);

  useEffect(() => {
    if (!workspace) return;
    const nextMarks = {};
    for (const enr of workspace.roster || []) {
      const existing = (workspace.marks || []).find(
        (m) =>
          String(m.assessment_id) === String(selectedAssessmentId) &&
          m.enrollment_id === enr.enrollment_id
      );
      nextMarks[enr.enrollment_id] = existing ? String(existing.score) : "";
    }
    setMarkDrafts(nextMarks);
  }, [workspace, selectedAssessmentId]);

  useEffect(() => {
    if (!workspace) return;
    const nextAtt = {};
    for (const enr of workspace.roster || []) {
      const existingAtt = (workspace.attendance || []).find(
        (a) => a.student_id === enr.student_id && a.date === sessionDate
      );
      nextAtt[enr.student_id] = existingAtt?.status || "Present";
    }
    setAttendanceDrafts(nextAtt);
  }, [sessionDate, workspace]);

  const isEditable = Boolean(workspace?.is_editable);
  const assessments = workspace?.assessments || [];
  const totalWeight = assessments.reduce((sum, a) => sum + Number(a.weight_percentage || 0), 0);
  const activeAssessment = assessments.find(
    (a) => String(a.assessment_id) === String(selectedAssessmentId)
  );

  const handleCreateAssessment = async (e) => {
    e.preventDefault();
    if (!isEditable) return;
    setSaving(true);
    try {
      await api.post(`/api/teacher/sections/${selectedSectionId}/assessments`, assessmentForm);
      showToast(`Created assessment "${assessmentForm.title}"`);
      setAssessmentForm({ title: "", max_score: 20, weight_percentage: 20 });
      loadSectionWorkspace(selectedSectionId);
    } catch (err) {
      showToast(getApiErrorMessage(err, "Failed to create assessment"), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAssessment = (a) => {
    if (!isEditable) return;
    showConfirm({
      title: "Delete Assessment",
      message: `Delete "${a.title}" and all entered student marks for this assessment?`,
      confirmText: "Delete",
      onConfirm: async () => {
        try {
          await api.delete(
            `/api/teacher/sections/${selectedSectionId}/assessments/${a.assessment_id}`
          );
          showToast("Assessment deleted");
          loadSectionWorkspace(selectedSectionId);
        } catch (err) {
          showToast(getApiErrorMessage(err, "Failed to delete assessment"), "error");
        }
      },
    });
  };

  const handleSaveMarks = async () => {
    if (!isEditable || !activeAssessment) return;
    const entries = (workspace?.roster || [])
      .filter((enr) => markDrafts[enr.enrollment_id] !== "" && markDrafts[enr.enrollment_id] !== undefined)
      .map((enr) => ({
        enrollment_id: enr.enrollment_id,
        score: Number(markDrafts[enr.enrollment_id]),
      }));

    if (entries.length === 0) {
      showToast("Enter at least one student mark before saving", "error");
      return;
    }

    const maxScore = Number(activeAssessment.max_score);
    const invalid = entries.find((e) => Number.isNaN(e.score) || e.score < 0 || e.score > maxScore);
    if (invalid) {
      showToast(`Scores must be between 0 and ${maxScore}`, "error");
      return;
    }

    setSaving(true);
    try {
      await api.post(`/api/teacher/sections/${selectedSectionId}/marks`, {
        assessment_id: activeAssessment.assessment_id,
        entries,
      });
      showToast(`Saved ${entries.length} marks for ${activeAssessment.title}`);
      loadSectionWorkspace(selectedSectionId);
    } catch (err) {
      showToast(getApiErrorMessage(err, "Failed to save marks"), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAttendance = async () => {
    if (!isEditable || !workspace?.roster?.length) return;
    setSaving(true);
    try {
      const entries = workspace.roster.map((enr) => ({
        student_id: enr.student_id,
        status: attendanceDrafts[enr.student_id] || "Present",
      }));
      await api.post(`/api/teacher/sections/${selectedSectionId}/attendance`, {
        session_date: sessionDate,
        entries,
      });
      showToast(`Attendance saved for ${sessionDate}`);
      loadSectionWorkspace(selectedSectionId);
    } catch (err) {
      showToast(getApiErrorMessage(err, "Failed to save attendance"), "error");
    } finally {
      setSaving(false);
    }
  };

  const markAllPresent = () => {
    if (!isEditable || !workspace?.roster) return;
    const next = {};
    for (const enr of workspace.roster) next[enr.student_id] = "Present";
    setAttendanceDrafts(next);
  };

  if (loadingHierarchy) {
    return (
      <div className="p-8 text-center text-sm text-[var(--text-muted)]">
        Loading instructor teaching workspace...
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="m-6 p-4 rounded-xl bg-red-50 text-red-700 text-sm flex justify-between items-center">
        <span>{error}</span>
        <button onClick={loadHierarchy} className="underline text-xs font-semibold">
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 space-y-5">
      {/* Header */}
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 mb-1">
            <ShieldCheck size={14} />
            Subject Teacher · {user?.department_name || user?.course_id || "Department"}
          </span>
          <h1 className="text-xl font-bold text-[var(--text-primary)]">
            Welcome, {user?.name || "Instructor"}
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Browse academic years and semesters, manage custom section assessments, enter marks, and log attendance.
          </p>
        </div>
        {user?.is_department_head && (
          <Link
            to="/department-head/dashboard"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 self-start md:self-auto"
          >
            <Building2 size={14} />
            Open Department Head Workspace
          </Link>
        )}
      </div>

      {visibleSections.length === 0 ? (
        <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl p-8 text-center text-sm text-[var(--text-muted)]">
          {scopeFilter === "past"
            ? "No closed past semester sections found for your instructor account."
            : "No class sections are assigned to your instructor account yet."}
        </div>
      ) : (
        <>
          {/* Hierarchical Temporal + Multi-Section Navigator */}
          <HierarchyNavigator
            years={years}
            selectedYear={selectedYear}
            onYearChange={handleYearChange}
            semesters={semestersForYear}
            selectedSemesterId={selectedSemesterId}
            onSemesterChange={handleSemesterChange}
            sections={sectionsForSemester}
            selectedSectionId={selectedSectionId}
            onSectionChange={setSelectedSectionId}
          />

          {/* Read-Only Banner for Closed Past Semesters */}
          {workspace && !isEditable && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center gap-2">
              <Lock size={15} className="shrink-0" />
              <span>
                <strong>Closed Semester (Read-Only Mode):</strong> This term has ended. Historical rosters, attendance logs, assessments, and submitted grades are preserved for viewing and cannot be modified.
              </span>
            </div>
          )}

          {/* Sub-Tab Bar */}
          <div className="flex flex-wrap gap-2">
            {[
              { key: "roster", label: "Roster", icon: Users },
              { key: "attendance", label: "Attendance", icon: FileCheck },
              { key: "marks", label: "Assessments & Marks", icon: Award },
              { key: "summary", label: "Grade Summary", icon: BarChart2 },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setSubTab(t.key)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                    subTab === t.key
                      ? "bg-blue-600 text-white shadow-sm"
                      : "bg-[var(--bg-card)] text-[var(--text-primary)] border border-[var(--border-color)] hover:bg-[var(--bg-hover)]"
                  }`}
                >
                  <Icon size={14} />
                  {t.label}
                </button>
              );
            })}
          </div>

          {loadingWorkspace || !workspace ? (
            <div className="p-8 text-center text-sm text-[var(--text-muted)]">
              Loading section workspace...
            </div>
          ) : (
            <>
              {/* 1. Roster Tab */}
              {subTab === "roster" && (
                <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl overflow-x-auto">
                  <div className="px-4 py-3 border-b border-[var(--border-color)] flex justify-between items-center">
                    <h2 className="text-sm font-semibold">
                      Enrolled Roster ({workspace.roster.length} / {workspace.section.capacity})
                    </h2>
                    <span className="text-xs text-[var(--text-muted)]">
                      {workspace.section.schedule_summary || "TBA"} · {workspace.section.room || "Room TBA"}
                    </span>
                  </div>
                  {workspace.roster.length === 0 ? (
                    <div className="p-6 text-center text-sm text-[var(--text-muted)]">
                      No students enrolled in this section.
                    </div>
                  ) : (
                    <table className="w-full text-sm">
                      <thead className="bg-[var(--bg-primary)] text-xs text-[var(--text-muted)]">
                        <tr>
                          <th className="text-left px-4 py-2.5">Student ID</th>
                          <th className="text-left px-4 py-2.5">Full Name</th>
                          <th className="text-left px-4 py-2.5">Year</th>
                          <th className="text-left px-4 py-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-color)]">
                        {workspace.roster.map((enr) => (
                          <tr key={enr.enrollment_id}>
                            <td className="px-4 py-2.5 font-medium">{enr.student_id}</td>
                            <td className="px-4 py-2.5">{enr.Student?.name}</td>
                            <td className="px-4 py-2.5 text-xs">{enr.Student?.year_of_study || "-"}</td>
                            <td className="px-4 py-2.5 text-xs">{enr.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {/* 2. Attendance Tab */}
              {subTab === "attendance" && (
                <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <label className="text-xs font-semibold">Session Date:</label>
                      <input
                        type="date"
                        value={sessionDate}
                        onChange={(e) => setSessionDate(e.target.value)}
                        className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)]"
                      />
                    </div>
                    {isEditable && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={markAllPresent}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-color)] hover:bg-[var(--bg-hover)]"
                        >
                          Mark All Present
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={handleSaveAttendance}
                          className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          {saving ? "Saving..." : "Save Attendance"}
                        </button>
                      </div>
                    )}
                  </div>

                  <table className="w-full text-sm">
                    <thead className="bg-[var(--bg-primary)] text-xs text-[var(--text-muted)]">
                      <tr>
                        <th className="text-left px-4 py-2">Student</th>
                        <th className="text-left px-4 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-color)]">
                      {workspace.roster.map((enr) => (
                        <tr key={enr.enrollment_id}>
                          <td className="px-4 py-2">
                            <span className="font-medium">{enr.Student?.name}</span>{" "}
                            <span className="text-xs text-[var(--text-muted)]">({enr.student_id})</span>
                          </td>
                          <td className="px-4 py-2">
                            <div className="flex gap-1.5">
                              {["Present", "Absent", "Excused"].map((st) => (
                                <button
                                  key={st}
                                  type="button"
                                  disabled={!isEditable}
                                  onClick={() =>
                                    setAttendanceDrafts((prev) => ({
                                      ...prev,
                                      [enr.student_id]: st,
                                    }))
                                  }
                                  className={`px-2.5 py-1 rounded text-xs font-medium transition ${
                                    attendanceDrafts[enr.student_id] === st
                                      ? st === "Present"
                                        ? "bg-emerald-600 text-white"
                                        : st === "Absent"
                                          ? "bg-red-600 text-white"
                                          : "bg-amber-600 text-white"
                                      : "bg-[var(--bg-primary)] border border-[var(--border-color)]"
                                  } disabled:opacity-60`}
                                >
                                  {st}
                                </button>
                              ))}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* 3. Custom Assessments & Marks Tab */}
              {subTab === "marks" && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Left: Custom Assessments Manager */}
                  <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl p-4 space-y-4 h-fit">
                    <div className="flex justify-between items-center">
                      <h2 className="text-sm font-semibold">Section Assessments</h2>
                      <span className="text-xs font-semibold text-indigo-600">
                        Total: {totalWeight}% / 100%
                      </span>
                    </div>

                    <div className="space-y-2">
                      {assessments.length === 0 ? (
                        <p className="text-xs text-[var(--text-muted)]">
                          No assessments created yet for this section.
                        </p>
                      ) : (
                        assessments.map((a) => (
                          <div
                            key={a.assessment_id}
                            onClick={() => setSelectedAssessmentId(a.assessment_id)}
                            className={`p-2.5 rounded-lg border cursor-pointer flex items-center justify-between text-xs ${
                              String(selectedAssessmentId) === String(a.assessment_id)
                                ? "border-blue-500 bg-blue-50/50"
                                : "border-[var(--border-color)]"
                            }`}
                          >
                            <div>
                              <div className="font-semibold text-[var(--text-primary)]">{a.title}</div>
                              <div className="text-[var(--text-muted)]">
                                Max: {a.max_score} · Weight: {a.weight_percentage}%
                              </div>
                            </div>
                            {isEditable && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteAssessment(a);
                                }}
                                className="p-1 text-red-600 hover:bg-red-50 rounded"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        ))
                      )}
                    </div>

                    {isEditable && (
                      <form onSubmit={handleCreateAssessment} className="pt-3 border-t border-[var(--border-color)] space-y-2.5">
                        <h3 className="text-xs font-semibold flex items-center gap-1">
                          <PlusCircle size={13} /> Add Custom Assessment
                        </h3>
                        <input
                          required
                          placeholder="Title (e.g. Quiz 1, Midterm)"
                          value={assessmentForm.title}
                          onChange={(e) =>
                            setAssessmentForm({ ...assessmentForm, title: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)]"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="number"
                            min={1}
                            required
                            placeholder="Max Score"
                            value={assessmentForm.max_score}
                            onChange={(e) =>
                              setAssessmentForm({ ...assessmentForm, max_score: e.target.value })
                            }
                            className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)]"
                          />
                          <input
                            type="number"
                            min={1}
                            max={100}
                            required
                            placeholder="Weight %"
                            value={assessmentForm.weight_percentage}
                            onChange={(e) =>
                              setAssessmentForm({
                                ...assessmentForm,
                                weight_percentage: e.target.value,
                              })
                            }
                            className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)]"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={saving}
                          className="w-full py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50"
                        >
                          Create Assessment
                        </button>
                      </form>
                    )}
                  </div>

                  {/* Right: Marks Entry Grid */}
                  <div className="lg:col-span-2 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-semibold">
                          {activeAssessment
                            ? `Marks Entry: ${activeAssessment.title} (Max ${activeAssessment.max_score})`
                            : "Select or create an assessment"}
                        </h2>
                      </div>
                      {isEditable && activeAssessment && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={handleSaveMarks}
                          className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
                        >
                          {saving ? "Saving..." : "Save Marks"}
                        </button>
                      )}
                    </div>

                    {activeAssessment && (
                      <table className="w-full text-sm">
                        <thead className="bg-[var(--bg-primary)] text-xs text-[var(--text-muted)]">
                          <tr>
                            <th className="text-left px-4 py-2">Student</th>
                            <th className="text-right px-4 py-2">
                              Score (0 – {activeAssessment.max_score})
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-color)]">
                          {workspace.roster.map((enr) => (
                            <tr key={enr.enrollment_id}>
                              <td className="px-4 py-2">
                                <span className="font-medium">{enr.Student?.name}</span>{" "}
                                <span className="text-xs text-[var(--text-muted)]">({enr.student_id})</span>
                              </td>
                              <td className="px-4 py-2 text-right">
                                <input
                                  type="number"
                                  min={0}
                                  max={activeAssessment.max_score}
                                  step="0.5"
                                  disabled={!isEditable}
                                  value={markDrafts[enr.enrollment_id] ?? ""}
                                  onChange={(e) =>
                                    setMarkDrafts((prev) => ({
                                      ...prev,
                                      [enr.enrollment_id]: e.target.value,
                                    }))
                                  }
                                  className="w-24 px-2 py-1 text-right text-xs rounded border border-[var(--border-color)] bg-[var(--bg-primary)] disabled:opacity-60"
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              )}

              {/* 4. Grade Summary Tab */}
              {subTab === "summary" && (
                <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl overflow-x-auto">
                  <div className="px-4 py-3 border-b border-[var(--border-color)]">
                    <h2 className="text-sm font-semibold">Weighted Grade & Attendance Summary</h2>
                  </div>
                  <table className="w-full text-sm">
                    <thead className="bg-[var(--bg-primary)] text-xs text-[var(--text-muted)]">
                      <tr>
                        <th className="text-left px-4 py-2.5">Student</th>
                        <th className="text-center px-4 py-2.5">Attendance %</th>
                        <th className="text-center px-4 py-2.5">Evaluated Weight</th>
                        <th className="text-center px-4 py-2.5">Weighted Score</th>
                        <th className="text-center px-4 py-2.5">Letter Grade</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-color)]">
                      {workspace.grade_summary.map((row) => (
                        <tr key={row.enrollment_id}>
                          <td className="px-4 py-2.5">
                            <div className="font-medium">{row.name}</div>
                            <div className="text-xs text-[var(--text-muted)]">{row.student_id}</div>
                          </td>
                          <td className="px-4 py-2.5 text-center">{row.attendance_pct}%</td>
                          <td className="px-4 py-2.5 text-center">{row.evaluated_weight}%</td>
                          <td className="px-4 py-2.5 text-center font-semibold">{row.weighted_score}%</td>
                          <td className="px-4 py-2.5 text-center">
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700">
                              {row.letter_grade}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
};

export default FacultyPanelDashboard;
