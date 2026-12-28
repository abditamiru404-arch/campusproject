import { useEffect, useState } from "react";
import api from "../../api/axios";
import DashboardChildPageTemplate from "../../ui/Templates/DashboardChildPageTemplate";
import { Award, Printer } from "lucide-react";

const AcademicTranscriptStudent = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadTranscript = async () => {
      setLoading(true);
      setError("");
      try {
        const res = await api.get("/api/enrollments/transcript");
        setData(res.data);
      } catch {
        setError("Unable to load academic transcript.");
      } finally {
        setLoading(false);
      }
    };
    loadTranscript();
  }, []);

  const latestResult = data?.semesterResults?.[data.semesterResults.length - 1];

  return (
    <DashboardChildPageTemplate
      title="Academic Transcript"
      desc="Official summary of registered courses, semester performance, SGPA, and cumulative CGPA."
      width="max-w-5xl"
    >
      {loading ? (
        <div className="p-8 text-center text-sm text-[var(--text-muted)]">Loading transcript...</div>
      ) : error ? (
        <div role="alert" className="p-4 rounded-xl bg-red-50 text-red-700 text-sm">
          {error}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl p-6 flex flex-wrap items-center justify-between gap-4 shadow-sm">
            <div>
              <h2 className="text-lg font-bold text-[var(--text-primary)]">{data?.student?.name}</h2>
              <p className="text-xs text-[var(--text-muted)]">
                ID: {data?.student?.student_id} • Program: {data?.student?.course_id} • Standing:{" "}
                <span className="font-semibold text-[var(--text-primary)]">
                  {data?.student?.academic_status || "Active"}
                </span>
              </p>
            </div>
            <div className="flex items-center gap-4">
              {latestResult && (
                <div className="px-4 py-2 rounded-lg bg-indigo-50 dark:bg-indigo-900/20 text-indigo-700 dark:text-indigo-300 text-xs font-semibold flex items-center gap-2">
                  <Award className="w-4 h-4" />
                  CGPA: {Number(latestResult.cgpa || 0).toFixed(2)}
                </div>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
              >
                <Printer className="w-4 h-4" /> Print Transcript
              </button>
            </div>
          </div>

          <div className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl overflow-hidden shadow-sm">
            <div className="px-5 py-3 bg-[var(--bg-secondary)] border-b border-[var(--border-color)] text-sm font-semibold text-[var(--text-primary)]">
              Course Enrollment History
            </div>
            {!data?.enrollments?.length ? (
              <div className="p-8 text-center text-sm text-[var(--text-muted)]">
                No course enrollments recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[var(--bg-secondary)] text-[var(--text-muted)] uppercase text-xs">
                    <tr>
                      <th className="px-4 py-3">Term</th>
                      <th className="px-4 py-3">Course Code</th>
                      <th className="px-4 py-3">Course Title</th>
                      <th className="px-4 py-3">Credits</th>
                      <th className="px-4 py-3">Instructor</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-color)]">
                    {data.enrollments.map((enr) => (
                      <tr key={enr.enrollment_id}>
                        <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                          {enr.CourseSection?.Semester?.academic_year} ({enr.CourseSection?.Semester?.term})
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-[var(--text-primary)]">
                          {enr.CourseSection?.Subject?.subject_id}
                        </td>
                        <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                          {enr.CourseSection?.Subject?.subject_name}
                        </td>
                        <td className="px-4 py-3 text-[var(--text-muted)]">
                          {enr.CourseSection?.Subject?.credit}
                        </td>
                        <td className="px-4 py-3 text-[var(--text-muted)]">
                          {enr.CourseSection?.Faculty?.name}
                        </td>
                        <td className="px-4 py-3">
                          <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300">
                            {enr.status}
                          </span>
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
    </DashboardChildPageTemplate>
  );
};

export default AcademicTranscriptStudent;
