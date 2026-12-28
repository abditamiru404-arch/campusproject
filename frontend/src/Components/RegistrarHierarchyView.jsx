import { useEffect, useMemo, useState } from "react";
import api from "../api/axios";
import { useConfirm } from "../context/ConfirmContext";
import HierarchyExplorer from "./HierarchyExplorer";
import PreviewDrawer from "./PreviewDrawer";
import ViewStateBanner from "./ViewStateBanner";
import { getTermLifecycleMeta, getStudentStatusMeta } from "../utils/termLifecycleUi";
import { Eye } from "lucide-react";
import { getApiErrorMessage } from "../utils/apiError.js";

const RegistrarHierarchyView = ({ isCentral = true, lockedCollege = null }) => {
  const { showConfirm } = useConfirm();

  const [semesters, setSemesters] = useState([]);
  const [colleges, setColleges] = useState([]);
  const [overview, setOverview] = useState(null);
  const [selectedYear, setSelectedYear] = useState("");
  const [selectedSemesterId, setSelectedSemesterId] = useState("");
  const [selectedCollegeId, setSelectedCollegeId] = useState(lockedCollege?.college_id || "");
  const [selectedDepartmentId, setSelectedDepartmentId] = useState("");
  const [previewStudent, setPreviewStudent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadData = async (collegeId = selectedCollegeId) => {
    setLoading(true);
    setError("");
    try {
      const ovUrl =
        isCentral && collegeId
          ? `/api/registrar/overview?college_id=${encodeURIComponent(collegeId)}`
          : "/api/registrar/overview";
      const [ovRes, semRes, colRes] = await Promise.all([
        api.get(ovUrl),
        api.get("/api/semesters").catch(() => ({ data: { data: [] } })),
        isCentral ? api.get("/api/colleges").catch(() => ({ data: { data: [] } })) : Promise.resolve({ data: { data: [] } }),
      ]);

      setOverview(ovRes.data);
      const semList = semRes.data?.data || [];
      setSemesters(semList);
      setColleges(colRes.data?.data || []);

      const active = ovRes.data?.summary?.active_semester || semList.find((s) => s.is_active) || semList[0];
      if (active) {
        setSelectedYear((prev) => prev || active.academic_year);
        setSelectedSemesterId((prev) => prev || active.semester_id);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load registrar hierarchy"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(selectedCollegeId);
  }, []);

  const years = useMemo(
    () => Array.from(new Set(semesters.map((s) => s.academic_year).filter(Boolean))).sort().reverse(),
    [semesters]
  );

  const semestersForYear = useMemo(
    () => semesters.filter((s) => !selectedYear || s.academic_year === selectedYear),
    [semesters, selectedYear]
  );

  const activeTerm = semesters.find((s) => String(s.semester_id) === String(selectedSemesterId));
  const termMeta = getTermLifecycleMeta(activeTerm);

  const students = useMemo(() => {
    const list = overview?.students || [];
    if (!selectedDepartmentId) return list;
    return list.filter((s) => String(s.department_id) === String(selectedDepartmentId));
  }, [overview, selectedDepartmentId]);

  const openStudentPreview = async (student) => {
    try {
      const res = await api.get(`/api/registrar/students/${student.student_id}/academic-summary`);
      setPreviewStudent(res.data);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load student academic summary"));
    }
  };

  const handleStatusChange = (student, nextStatus) => {
    if (!termMeta.isEditable || nextStatus === student.academic_status) return;
    showConfirm({
      title: "Confirm Academic Standing Change",
      message: `Change ${student.name} (${student.student_id}) standing to "${nextStatus}"?`,
      onConfirm: async () => {
        try {
          await api.patch(`/api/registrar/students/${student.student_id}/status`, {
            academic_status: nextStatus,
          });
          setSuccess(`Updated ${student.name} standing to ${nextStatus}`);
          loadData(selectedCollegeId);
        } catch (err) {
          setError(getApiErrorMessage(err, "Failed to update student standing"));
        }
      },
    });
  };

  return (
    <div className="space-y-4">
      <HierarchyExplorer
        years={years}
        selectedYear={selectedYear}
        onYearChange={(yr) => {
          setSelectedYear(yr);
          const first = semesters.find((s) => s.academic_year === yr);
          if (first) setSelectedSemesterId(first.semester_id);
        }}
        semesters={semestersForYear}
        selectedSemesterId={selectedSemesterId}
        onSemesterChange={setSelectedSemesterId}
        colleges={isCentral ? colleges : []}
        selectedCollegeId={selectedCollegeId}
        onCollegeChange={(cid) => {
          setSelectedCollegeId(cid);
          setSelectedDepartmentId("");
          loadData(cid);
        }}
        lockedCollegeName={!isCentral ? lockedCollege?.college_name || overview?.scope?.college_name : null}
        departments={overview?.departments || []}
        selectedDepartmentId={selectedDepartmentId}
        onDepartmentChange={setSelectedDepartmentId}
      />

      <ViewStateBanner
        loading={loading}
        error={error}
        onRetry={() => loadData(selectedCollegeId)}
        empty={!loading && !error && students.length === 0}
        emptyMessage="No students found in this college/department scope."
        success={success}
        readOnlyBanner={!termMeta.isEditable ? termMeta.bannerText : ""}
      />

      {!loading && !error && students.length > 0 && (
        <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[var(--bg-primary)] text-xs text-[var(--text-muted)]">
              <tr>
                <th className="text-left px-4 py-2.5">Student</th>
                <th className="text-left px-4 py-2.5">Department</th>
                <th className="text-left px-4 py-2.5">Standing</th>
                <th className="text-right px-4 py-2.5">Preview</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)]">
              {students.map((stu) => {
                const stMeta = getStudentStatusMeta(stu.academic_status);
                return (
                  <tr key={stu.student_id}>
                    <td className="px-4 py-2.5">
                      <div className="font-medium">{stu.name}</div>
                      <div className="text-xs text-[var(--text-muted)]">{stu.student_id}</div>
                    </td>
                    <td className="px-4 py-2.5 text-xs">{stu.Department?.department_name || stu.department_id}</td>
                    <td className="px-4 py-2.5">
                      {termMeta.isEditable ? (
                        <select
                          value={stu.academic_status}
                          onChange={(e) => handleStatusChange(stu, e.target.value)}
                          className="text-xs px-2 py-1 rounded border border-[var(--border-color)] bg-[var(--bg-primary)]"
                        >
                          {["active", "inactive", "graduated", "suspended"].map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className={`text-xs px-2 py-0.5 rounded-full border ${stMeta.badgeClass}`}>
                          {stMeta.label}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => openStudentPreview(stu)}
                        className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline"
                      >
                        <Eye size={13} /> Inspect
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <PreviewDrawer
        open={Boolean(previewStudent)}
        onClose={() => setPreviewStudent(null)}
        title={previewStudent?.student?.name || "Student Academic Record"}
        subtitle={`${previewStudent?.student?.student_id || ""} · ${previewStudent?.student?.Department?.department_name || ""}`}
      >
        <div className="space-y-3 text-sm">
          <div className="p-3 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-color)]">
            <p className="text-xs text-[var(--text-muted)]">Attendance Rate</p>
            <p className="text-lg font-bold">{previewStudent?.attendance_percentage ?? 100}%</p>
          </div>
          <div>
            <h3 className="text-xs font-semibold uppercase text-[var(--text-muted)] mb-2">
              Enrollments & Retake History
            </h3>
            <div className="space-y-2">
              {(previewStudent?.enrollments || []).map((enr) => (
                <div
                  key={enr.enrollment_id}
                  className="p-2.5 rounded-lg border border-[var(--border-color)] flex justify-between text-xs"
                >
                  <div>
                    <p className="font-semibold">
                      {enr.CourseSection?.Subject?.subject_name || enr.CourseSection?.subject_id}
                    </p>
                    <p className="text-[var(--text-muted)]">
                      {enr.CourseSection?.Semester?.academic_year} · {enr.CourseSection?.Semester?.term} · Sec {enr.CourseSection?.section_code}
                    </p>
                  </div>
                  <span className="font-medium capitalize">{enr.status}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </PreviewDrawer>
    </div>
  );
};

export default RegistrarHierarchyView;
