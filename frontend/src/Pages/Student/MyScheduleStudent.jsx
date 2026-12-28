import { useEffect, useState } from "react";
import api from "../../api/axios";
import DashboardChildPageTemplate from "../../ui/Templates/DashboardChildPageTemplate";
import { Calendar, MapPin, User } from "lucide-react";

const MyScheduleStudent = () => {
  const [enrollments, setEnrollments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadSchedule = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/api/enrollments/my");
      const active = (res.data?.data || []).filter((e) => e.status === "Enrolled");
      setEnrollments(active);
    } catch {
      setError("Unable to load your registered schedule.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSchedule();
  }, []);

  return (
    <DashboardChildPageTemplate
      title="My Registered Class Schedule"
      desc="Weekly schedule, rooms, and instructors for your enrolled course sections."
      width="max-w-5xl"
    >
      {loading ? (
        <div className="p-8 text-center text-sm text-[var(--text-muted)]">Loading schedule...</div>
      ) : error ? (
        <div role="alert" className="p-4 rounded-xl bg-red-50 text-red-700 text-sm flex justify-between">
          <span>{error}</span>
          <button onClick={loadSchedule} className="underline text-xs">Retry</button>
        </div>
      ) : enrollments.length === 0 ? (
        <div className="p-10 text-center rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm text-[var(--text-muted)]">
          You have no active enrolled sections yet. Visit Course Registration to enroll.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {enrollments.map((enr) => {
            const sec = enr.CourseSection;
            return (
              <div
                key={enr.enrollment_id}
                className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl p-5 shadow-sm space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                      {sec?.Subject?.subject_id} • Section {sec?.section_code}
                    </span>
                    <h3 className="text-base font-bold text-[var(--text-primary)]">
                      {sec?.Subject?.subject_name}
                    </h3>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300">
                    {sec?.Subject?.credit} Cr
                  </span>
                </div>

                <div className="text-xs text-[var(--text-muted)] space-y-1 pt-1">
                  <p className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-indigo-500" />
                    {sec?.schedule_summary || "Schedule TBA"}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-indigo-500" />
                    {sec?.room || "Room TBA"}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-indigo-500" />
                    {sec?.Faculty?.name || "Instructor TBA"}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </DashboardChildPageTemplate>
  );
};

export default MyScheduleStudent;
