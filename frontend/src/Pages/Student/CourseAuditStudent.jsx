import { useEffect, useMemo, useState } from "react";
import api from "../../api/axios";
import HierarchyNavigator from "../../Components/HierarchyNavigator";
import { Award, BookOpen, BarChart2, CheckCircle2 } from "lucide-react";
import { getApiErrorMessage } from "../../utils/apiError.js";

const CourseAuditStudent = () => {
  const [courses, setCourses] = useState([]);
  const [selectedYear, setSelectedYear] = useState("");
  const [selectedSemesterId, setSelectedSemesterId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAudit = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/api/students/me/course-audit");
      const list = res.data?.courses || [];
      setCourses(list);
      if (list.length > 0) {
        const active = list.find((c) => c.semester?.is_active) || list[0];
        setSelectedYear(active.semester?.academic_year || "");
        setSelectedSemesterId(active.semester_id || "");
      }
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load course audit"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAudit();
  }, []);

  const years = useMemo(() => {
    const set = new Set(courses.map((c) => c.semester?.academic_year).filter(Boolean));
    return Array.from(set).sort().reverse();
  }, [courses]);

  const semestersForYear = useMemo(() => {
    const map = new Map();
    for (const c of courses) {
      if (c.semester && (!selectedYear || c.semester.academic_year === selectedYear)) {
        map.set(c.semester_id, c.semester);
      }
    }
    return Array.from(map.values());
  }, [courses, selectedYear]);

  const visibleCourses = useMemo(() => {
    if (!selectedSemesterId) return courses;
    return courses.filter((c) => String(c.semester_id) === String(selectedSemesterId));
  }, [courses, selectedSemesterId]);

  if (loading) {
    return (
      <div className="p-8 text-center text-sm text-[var(--text-muted)]">
        Loading your course audit and assessments...
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="m-6 p-4 rounded-xl bg-red-50 text-red-700 text-sm flex justify-between items-center">
        <span>{error}</span>
        <button onClick={loadAudit} className="underline text-xs font-semibold">
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 space-y-5">
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-5">
        <h1 className="text-xl font-bold text-[var(--text-primary)] flex items-center gap-2">
          <Award size={20} className="text-indigo-600" />
          Course Audit — Assessments & Grade Breakdown
        </h1>
        <p className="text-xs text-[var(--text-muted)] mt-1">
          Inspect each registered course, its instructor-graded assessments, weights, attendance percentage, and course grade.
        </p>
      </div>

      {courses.length === 0 ? (
        <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl p-8 text-center text-sm text-[var(--text-muted)]">
          No enrolled or completed courses found yet.
        </div>
      ) : (
        <>
          <HierarchyNavigator
            years={years}
            selectedYear={selectedYear}
            onYearChange={(yr) => {
              setSelectedYear(yr);
              const first = courses.find((c) => c.semester?.academic_year === yr);
              if (first) setSelectedSemesterId(first.semester_id);
            }}
            semesters={semestersForYear}
            selectedSemesterId={selectedSemesterId}
            onSemesterChange={setSelectedSemesterId}
          />

          <div className="space-y-4">
            {visibleCourses.map((c) => (
              <div
                key={c.enrollment_id}
                className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl overflow-hidden"
              >
                {/* Course Header */}
                <div className="px-5 py-4 border-b border-[var(--border-color)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-[var(--bg-primary)]">
                  <div>
                    <div className="flex items-center gap-2">
                      <BookOpen size={16} className="text-blue-600" />
                      <h2 className="text-base font-bold text-[var(--text-primary)]">
                        {c.subject_name} ({c.subject_id})
                      </h2>
                      <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        Sec {c.section_code} · {c.credit} Cr
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      Instructor: {c.instructor_name} · Status: {c.status}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700">
                      <BarChart2 size={12} /> Attendance: {c.attendance_pct}%
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700">
                      <CheckCircle2 size={12} />
                      {c.weighted_score !== null ? `${c.weighted_score}% · ` : ""}
                      Grade: {c.letter_grade}
                    </span>
                  </div>
                </div>

                {/* Assessments Table */}
                {c.assessments.length === 0 ? (
                  <div className="p-4 text-xs text-[var(--text-muted)]">
                    No individual assessments posted by the instructor yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-[var(--bg-primary)] text-xs text-[var(--text-muted)]">
                        <tr>
                          <th className="text-left px-5 py-2.5">Assessment</th>
                          <th className="text-center px-4 py-2.5">Weight</th>
                          <th className="text-right px-5 py-2.5">Score</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-color)]">
                        {c.assessments.map((a) => (
                          <tr key={a.assessment_id}>
                            <td className="px-5 py-2.5 font-medium text-[var(--text-primary)]">
                              {a.title}
                            </td>
                            <td className="px-4 py-2.5 text-center text-xs text-[var(--text-muted)]">
                              {a.weight_percentage}%
                            </td>
                            <td className="px-5 py-2.5 text-right font-semibold">
                              {a.score !== null ? `${a.score} / ${a.max_score}` : "Pending"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default CourseAuditStudent;
