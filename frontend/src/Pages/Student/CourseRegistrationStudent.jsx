import { useEffect, useMemo, useState } from "react";
import api from "../../api/axios";
import DashboardChildPageTemplate from "../../ui/Templates/DashboardChildPageTemplate";
import { useToast } from "../../context/ToastContext";
import { useConfirm } from "../../context/ConfirmContext";
import { AlertCircle, BookOpen, CheckCircle, Search, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import CostSharingEligibilityCard from "../../Components/costSharing/CostSharingEligibilityCard";
import { useAsyncData } from "../../hooks/useAsyncData";
import { getEligibility } from "../../api/costSharing";
import { getApiErrorMessage } from "../../utils/apiError";
import { toCostSharingPeriod } from "../../utils/costSharing";

const MAX_CREDITS = 21;

const CourseRegistrationStudent = () => {
  const [sections, setSections] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [errorBanner, setErrorBanner] = useState("");

  const { showToast } = useToast();
  const { showConfirm } = useConfirm();

  // Cost-sharing clearance gate for the active term. The enrollment endpoint
  // enforces the same rule server-side; this card only explains it up front.
  const identityRequest = useAsyncData(
    () => api.get("/api/students/me/overview").then((response) => response.data?.student || null),
    [],
  );
  const activeTermRequest = useAsyncData(
    () =>
      api.get("/api/semesters").then((response) => {
        const list = response.data?.data || [];
        return list.find((semester) => semester.is_active) || null;
      }),
    [],
  );

  const costSharingPeriod = useMemo(
    () => toCostSharingPeriod(activeTermRequest.data),
    [activeTermRequest.data],
  );
  const ownStudentId = identityRequest.data?.student_id || null;

  const eligibilityRequest = useAsyncData(
    () =>
      ownStudentId && costSharingPeriod
        ? getEligibility(ownStudentId, costSharingPeriod)
        : Promise.resolve(null),
    [ownStudentId, costSharingPeriod?.academic_year, costSharingPeriod?.semester],
  );

  const loadData = async () => {
    setLoading(true);
    setErrorBanner("");
    try {
      const [secRes, enrRes] = await Promise.all([
        api.get("/api/sections"),
        api.get("/api/enrollments/my"),
      ]);
      setSections(secRes.data?.data || []);
      setEnrollments(enrRes.data?.data || []);
    } catch {
      setErrorBanner("Unable to load course sections. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const activeEnrollments = useMemo(
    () => enrollments.filter((e) => e.status === "Enrolled"),
    [enrollments]
  );

  const enrolledSectionIds = useMemo(
    () => new Set(activeEnrollments.map((e) => e.section_id)),
    [activeEnrollments]
  );

  const currentCredits = useMemo(
    () => activeEnrollments.reduce((sum, e) => sum + (e.CourseSection?.Subject?.credit || 0), 0),
    [activeEnrollments]
  );

  const filteredSections = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sections;
    return sections.filter(
      (s) =>
        s.Subject?.subject_name?.toLowerCase().includes(q) ||
        s.Subject?.subject_id?.toLowerCase().includes(q) ||
        s.Faculty?.name?.toLowerCase().includes(q) ||
        s.section_code?.toLowerCase().includes(q)
    );
  }, [sections, search]);

  const handleEnroll = async (section) => {
    setBusyId(section.section_id);
    setErrorBanner("");
    try {
      await api.post("/api/enrollments", { section_id: section.section_id });
      showToast(`Enrolled in ${section.Subject?.subject_name} (${section.section_code})`);
      loadData();
    } catch (err) {
      const msg = getApiErrorMessage(err, "Enrollment failed");
      setErrorBanner(msg);
      showToast(msg, "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleDrop = (enrollment) => {
    showConfirm({
      title: "Drop Course Section",
      message: `Are you sure you want to drop ${enrollment.CourseSection?.Subject?.subject_name}?`,
      onConfirm: async () => {
        setBusyId(enrollment.enrollment_id);
        setErrorBanner("");
        try {
          await api.delete(`/api/enrollments/${enrollment.enrollment_id}`);
          showToast("Course dropped successfully");
          loadData();
        } catch (err) {
          const msg = getApiErrorMessage(err, "Failed to drop course");
          setErrorBanner(msg);
          showToast(msg, "error");
        } finally {
          setBusyId(null);
        }
      },
    });
  };

  const creditPct = Math.min(100, Math.round((currentCredits / MAX_CREDITS) * 100));

  return (
    <DashboardChildPageTemplate
      title="Course Registration (Add / Drop)"
      desc="Browse open sections, check seat availability and prerequisites, and manage your semester load."
      width="max-w-6xl"
    >
      {/* Cost-sharing clearance: the registration prerequisite for this term */}
      {costSharingPeriod ? (
        <div className="mb-6">
          <CostSharingEligibilityCard
            eligibility={eligibilityRequest.data}
            period={costSharingPeriod}
            loading={identityRequest.loading || activeTermRequest.loading || eligibilityRequest.loading}
            error={
              eligibilityRequest.error
                ? getApiErrorMessage(eligibilityRequest.error, "Eligibility could not be checked.")
                : null
            }
            onRetry={eligibilityRequest.reload}
            actions={
              <Link to="../CostSharingStudentSummary" className="ui-btn ui-btn-secondary ui-btn-sm">
                View cost-sharing record
              </Link>
            }
          />
        </div>
      ) : (
        !activeTermRequest.loading && (
          <div className="mb-6 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] p-4 text-sm text-[var(--text-muted)]">
            Cost-sharing eligibility is unavailable because no active academic term
            could be resolved for this semester.
          </div>
        )
      )}

      {/* Credit Load Status Bar (HCI: Visibility of System Status) */}
      <div className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl p-5 mb-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <BookOpen className="w-4 h-4 text-indigo-500" />
            Current Semester Credit Load
          </div>
          <span className="text-sm font-bold text-indigo-600 dark:text-indigo-400">
            {currentCredits} / {MAX_CREDITS} Credits
          </span>
        </div>
        <div className="w-full h-2.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all ${creditPct > 90 ? "bg-amber-500" : "bg-indigo-600"}`}
            style={{ width: `${creditPct}%` }}
          />
        </div>
      </div>

      {/* Inline Error Recovery Banner */}
      {errorBanner && (
        <div
          role="alert"
          className="mb-6 flex items-center justify-between gap-3 p-4 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-sm"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorBanner}</span>
          </div>
          <button onClick={() => setErrorBanner("")} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Search Bar */}
      <div className="relative mb-6">
        <Search className="w-4 h-4 absolute left-3.5 top-3 text-[var(--text-muted)]" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by subject name, code, section, or instructor..."
          aria-label="Search course sections"
          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-[var(--text-primary)] text-sm"
        />
      </div>

      {/* Available Sections */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
        {loading ? (
          <div className="col-span-2 p-8 text-center text-sm text-[var(--text-muted)]">
            Loading available sections...
          </div>
        ) : filteredSections.length === 0 ? (
          <div className="col-span-2 p-8 text-center text-sm text-[var(--text-muted)] bg-[var(--bg-primary)] rounded-xl border border-[var(--border-color)]">
            No matching course sections found.
          </div>
        ) : (
          filteredSections.map((sec) => {
            const isFull = sec.enrolled_count >= sec.capacity;
            const isEnrolled = enrolledSectionIds.has(sec.section_id);
            const seatPct = Math.min(100, Math.round((sec.enrolled_count / sec.capacity) * 100));

            return (
              <div
                key={sec.section_id}
                className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl p-5 flex flex-col justify-between shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <span className="text-xs font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
                        {sec.Subject?.subject_id} • Section {sec.section_code}
                      </span>
                      <h3 className="text-base font-bold text-[var(--text-primary)]">
                        {sec.Subject?.subject_name}
                      </h3>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300">
                      {sec.Subject?.credit} Cr
                    </span>
                  </div>

                  <p className="text-xs text-[var(--text-muted)] mb-3">
                    Instructor: <span className="font-medium text-[var(--text-primary)]">{sec.Faculty?.name}</span>
                    {sec.schedule_summary ? ` • ${sec.schedule_summary}` : ""}
                    {sec.room ? ` • Room ${sec.room}` : ""}
                  </p>

                  {/* Seat Capacity Indicator */}
                  <div className="mb-4">
                    <div className="flex justify-between text-xs text-[var(--text-muted)] mb-1">
                      <span>Seat Availability</span>
                      <span className={isFull ? "text-red-600 font-semibold" : ""}>
                        {sec.enrolled_count} / {sec.capacity} enrolled
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${isFull ? "bg-red-500" : "bg-emerald-500"}`}
                        style={{ width: `${seatPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {isEnrolled ? (
                  <span className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-300 text-xs font-semibold">
                    <CheckCircle className="w-4 h-4" /> Enrolled
                  </span>
                ) : (
                  <button
                    disabled={isFull || busyId === sec.section_id}
                    onClick={() => handleEnroll(sec)}
                    className="w-full py-2 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-300 dark:disabled:bg-gray-700 disabled:cursor-not-allowed text-white text-xs font-semibold transition"
                  >
                    {busyId === sec.section_id ? "Enrolling..." : isFull ? "Section Full" : "Enroll in Section"}
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* My Active Enrollments */}
      <div className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl p-5 shadow-sm">
        <h2 className="text-base font-semibold text-[var(--text-primary)] mb-4">My Enrolled Courses</h2>
        {activeEnrollments.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">You have not enrolled in any courses yet.</p>
        ) : (
          <div className="divide-y divide-[var(--border-color)]">
            {activeEnrollments.map((enr) => (
              <div key={enr.enrollment_id} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    {enr.CourseSection?.Subject?.subject_name} ({enr.CourseSection?.section_code})
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {enr.CourseSection?.Subject?.credit} Credits • {enr.CourseSection?.Faculty?.name}
                  </p>
                </div>
                <button
                  disabled={busyId === enr.enrollment_id}
                  onClick={() => handleDrop(enr)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Drop
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardChildPageTemplate>
  );
};

export default CourseRegistrationStudent;
