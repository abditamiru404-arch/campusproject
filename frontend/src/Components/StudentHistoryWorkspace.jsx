import { useEffect, useMemo, useState } from "react";
import api from "../api/axios";
import HierarchyExplorer from "./HierarchyExplorer";
import PreviewDrawer from "./PreviewDrawer";
import ViewStateBanner from "./ViewStateBanner";
import { getTermLifecycleMeta } from "../utils/termLifecycleUi";
import { getApiErrorMessage } from "../utils/apiError.js";

const StudentHistoryWorkspace = () => {
  const [courses, setCourses] = useState([]);
  const [selectedYear, setSelectedYear] = useState("");
  const [selectedSemesterId, setSelectedSemesterId] = useState("");
  const [previewCourse, setPreviewCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadHistory = async () => {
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
      setError(getApiErrorMessage(err, "Failed to load academic history"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const years = useMemo(
    () => Array.from(new Set(courses.map((c) => c.semester?.academic_year).filter(Boolean))).sort().reverse(),
    [courses]
  );

  const semestersForYear = useMemo(() => {
    const map = new Map();
    for (const c of courses) {
      if (c.semester && (!selectedYear || c.semester.academic_year === selectedYear)) {
        map.set(c.semester_id, c.semester);
      }
    }
    return Array.from(map.values());
  }, [courses, selectedYear]);

  const activeTerm = semestersForYear.find((s) => String(s.semester_id) === String(selectedSemesterId));
  const termMeta = getTermLifecycleMeta(activeTerm);

  const visibleCourses = useMemo(() => {
    if (!selectedSemesterId) return courses;
    return courses.filter((c) => String(c.semester_id) === String(selectedSemesterId));
  }, [courses, selectedSemesterId]);

  return (
    <div className="space-y-4">
      {courses.length > 0 && (
        <HierarchyExplorer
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
      )}

      <ViewStateBanner
        loading={loading}
        error={error}
        onRetry={loadHistory}
        empty={!loading && !error && visibleCourses.length === 0}
        emptyMessage="No course history recorded for this semester."
        readOnlyBanner={activeTerm && !termMeta.isEditable ? termMeta.bannerText : ""}
      />

      {!loading && !error && visibleCourses.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleCourses.map((c) => (
            <div
              key={c.enrollment_id}
              onClick={() => setPreviewCourse(c)}
              className="p-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] hover:border-blue-400 cursor-pointer transition space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    {c.subject_name} ({c.subject_id})
                  </h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    Sec {c.section_code} · {c.instructor_name} · {c.credit} Cr
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700">
                  {c.letter_grade}
                </span>
              </div>
              <div className="flex justify-between text-xs text-[var(--text-muted)]">
                <span>Attendance: {c.attendance_pct}%</span>
                <span>{c.assessments.length} Assessments →</span>
              </div>
            </div>
          ))}
        </div>
      )}

      <PreviewDrawer
        open={Boolean(previewCourse)}
        onClose={() => setPreviewCourse(null)}
        title={previewCourse ? `${previewCourse.subject_name} (${previewCourse.subject_id})` : ""}
        subtitle={previewCourse ? `Instructor: ${previewCourse.instructor_name} · Attendance: ${previewCourse.attendance_pct}%` : ""}
      >
        {(previewCourse?.assessments || []).length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">No assessment marks posted yet.</p>
        ) : (
          <div className="ui-table-scroll">
          <table className="w-full text-sm">
            <thead className="bg-[var(--bg-primary)] text-xs text-[var(--text-muted)]">
              <tr>
                <th className="text-left px-3 py-2">Assessment</th>
                <th className="text-center px-3 py-2">Weight</th>
                <th className="text-right px-3 py-2">Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)]">
              {previewCourse.assessments.map((a) => (
                <tr key={a.assessment_id}>
                  <td className="px-3 py-2 font-medium">{a.title}</td>
                  <td className="px-3 py-2 text-center text-xs">{a.weight_percentage}%</td>
                  <td className="px-3 py-2 text-right font-semibold">
                    {a.score !== null ? `${a.score} / ${a.max_score}` : "Pending"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </PreviewDrawer>
    </div>
  );
};

export default StudentHistoryWorkspace;
