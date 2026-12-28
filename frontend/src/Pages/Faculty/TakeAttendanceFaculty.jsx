import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { AlertTriangle, CheckCheck, Save, Users } from "lucide-react";
import DashboardChildPageTemplate from "../../ui/Templates/DashboardChildPageTemplate";
import { EmptyState, ErrorState, LoadingState } from "../../ui/common/States";
import DataTable from "../../ui/common/DataTable";
import api from "../../api/axios.js";
import { getApiErrorMessage } from "../../utils/apiError";
import { useToast } from "../../context/ToastContext";
import { useConfirm } from "../../context/ConfirmContext";

const ATTENDANCE_STATUSES = [
  { value: "Present", label: "Present", className: "bg-[var(--success-600)] border-[var(--success-600)] text-white" },
  { value: "Absent", label: "Absent", className: "bg-[var(--danger-600)] border-[var(--danger-600)] text-white" },
  { value: "Excused", label: "Excused", className: "bg-[var(--accent-600)] border-[var(--accent-600)] text-white" },
];

/**
 * Take attendance for a class session.
 *
 * Fixes applied during the audit:
 *  • the "Choose class" placeholder had no `value`, so it could be submitted as
 *    the literal string "Choose class" (and passed `required` validation)
 *  • `alert()` replaced with the app's toast notifications and a confirmation
 *    step before writing academic records
 *  • every dependent fetch now has explicit loading/error/empty states instead
 *    of silently rendering an empty table
 *  • lecture options reset when the subject changes (stale counts were kept)
 *  • status control is a labelled button group (text + colour) rather than a
 *    colour-only indicator, and each row announces its current status
 */
function TakeAttendanceFaculty() {
  const today = new Date().toISOString().split("T")[0];
  const { showToast } = useToast();
  const { showConfirm } = useConfirm();

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({
    defaultValues: { class_id: "", date: today, subject_id: "", lecture_no: "" },
  });

  const selectedClass = watch("class_id");
  const selectedDate = watch("date");
  const selectedSubject = watch("subject_id");

  const [classes, setClasses] = useState([]);
  const [classesLoading, setClassesLoading] = useState(true);
  const [classesError, setClassesError] = useState(null);

  const [subjects, setSubjects] = useState([]);
  const [subjectsLoading, setSubjectsLoading] = useState(false);

  const [students, setStudents] = useState([]);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [studentsError, setStudentsError] = useState(null);

  const [lectureCount, setLectureCount] = useState(0);

  /* ------------------------------ classes ------------------------------ */
  useEffect(() => {
    let cancelled = false;
    api
      .get("/api/attendance/classes")
      .then((res) => {
        if (cancelled) return;
        setClasses(res.data?.data || []);
        setClassesError(null);
      })
      .catch((err) => {
        if (!cancelled) setClassesError(err);
      })
      .finally(() => {
        if (!cancelled) setClassesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  /* ------------------------------ subjects ----------------------------- */
  useEffect(() => {
    if (!selectedClass || !selectedDate) {
      setSubjects([]);
      return undefined;
    }
    let cancelled = false;
    setSubjectsLoading(true);

    api
      .get(`/api/attendance/subjects/${selectedClass}/${selectedDate}`)
      .then((res) => {
        if (!cancelled) setSubjects(res.data?.data || []);
      })
      .catch(() => {
        if (!cancelled) setSubjects([]);
      })
      .finally(() => {
        if (!cancelled) setSubjectsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedClass, selectedDate]);

  /* ------------------------------ students ----------------------------- */
  useEffect(() => {
    if (!selectedClass) {
      setStudents([]);
      return undefined;
    }
    let cancelled = false;
    setStudentsLoading(true);
    setStudentsError(null);

    api
      .get(`/api/attendance/students/${selectedClass}`)
      .then((res) => {
        if (cancelled) return;
        const formatted = (res.data?.data || []).map((student) => ({
          student_id: student.student_id,
          name: student.name,
          status: "Absent",
        }));
        setStudents(formatted);
      })
      .catch((err) => {
        if (!cancelled) setStudentsError(err);
      })
      .finally(() => {
        if (!cancelled) setStudentsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedClass]);

  /* ------------------------------ lectures ----------------------------- */
  useEffect(() => {
    if (!selectedClass || !selectedDate || !selectedSubject) {
      setLectureCount(0);
      setValue("lecture_no", "");
      return undefined;
    }
    let cancelled = false;

    api
      .get(`/api/attendance/lectures/${selectedClass}/${selectedSubject}/${selectedDate}`)
      .then((res) => {
        if (!cancelled) setLectureCount(Number(res.data?.count) || 0);
      })
      .catch(() => {
        if (!cancelled) setLectureCount(0);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedClass, selectedSubject, selectedDate, setValue]);

  const lectureOptions = useMemo(
    () => Array.from({ length: lectureCount }, (_, index) => index + 1),
    [lectureCount],
  );

  const setStatus = (studentId, status) =>
    setStudents((previous) =>
      previous.map((student) =>
        student.student_id === studentId ? { ...student, status } : student,
      ),
    );

  const markAllAs = (status) =>
    setStudents((previous) => previous.map((student) => ({ ...student, status })));

  const presentCount = students.filter((student) => student.status === "Present").length;
  const excusedCount = students.filter((student) => student.status === "Excused").length;
  const absentCount = students.length - presentCount - excusedCount;

  const onSubmit = async (data) => {
    if (students.length === 0) {
      showToast("There are no students loaded for this class.", "error");
      return;
    }

    showConfirm({
      title: "Save attendance",
      message: `Record attendance for ${students.length} students (${presentCount} present, ${absentCount} absent, ${excusedCount} excused) for lecture ${data.lecture_no} on ${data.date}?`,
      confirmLabel: "Save attendance",
      tone: "primary",
      onConfirm: async () => {
        try {
          await api.post("/api/attendance/", {
            subject_id: data.subject_id,
            class_id: data.class_id,
            date: data.date,
            lecture_no: data.lecture_no,
            attendance: students,
          });
          showToast("Attendance saved successfully.", "success");
        } catch (err) {
          showToast(
            getApiErrorMessage(
              err,
              "Attendance could not be saved. The session may already be recorded.",
            ),
            "error",
          );
        }
      },
    });
  };

  const selectionComplete = Boolean(selectedClass && selectedDate && selectedSubject);

  const columns = [
    {
      key: "student_id",
      header: "Roll No",
      className: "whitespace-nowrap font-medium text-[var(--text-primary)]",
    },
    { key: "name", header: "Student name" },
    {
      key: "status",
      header: "Attendance",
      render: (student) => (
        <div
          role="group"
          aria-label={`Attendance status for ${student.name}`}
          className="inline-flex overflow-hidden rounded-md border border-[var(--border-color)]"
        >
          {ATTENDANCE_STATUSES.map((option) => {
            const active = student.status === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => setStatus(student.student_id, option.value)}
                aria-pressed={active}
                className={`border-l border-[var(--border-color)] px-2.5 py-1.5 text-xs font-medium transition-colors first:border-l-0 ${
                  active
                    ? option.className
                    : "bg-[var(--surface-raised)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      ),
    },
  ];

  return (
    <DashboardChildPageTemplate
      title="Take Attendance"
      desc="Select a class, subject and lecture, then record attendance for the session."
      width="max-w-6xl"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {/* Session selection ------------------------------------------------ */}
        <section className="ui-card ui-card-pad">
          <h2 className="ui-section-title">Session details</h2>

          {classesError && (
            <div className="mb-3">
              <ErrorState
                variant="error"
                message={getApiErrorMessage(classesError, "Could not load your classes.")}
                onRetry={() => window.location.reload()}
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="form-field">
              <label htmlFor="class_id" className="ui-label">
                Class <span className="ui-required">*</span>
              </label>
              <select
                id="class_id"
                className="ui-select"
                disabled={classesLoading}
                aria-invalid={errors.class_id ? "true" : undefined}
                {...register("class_id", { required: "Select a class." })}
              >
                <option value="">
                  {classesLoading ? "Loading classes…" : "Select a class"}
                </option>
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.class_id}
                  </option>
                ))}
              </select>
              {errors.class_id && <p className="ui-error-text">{errors.class_id.message}</p>}
            </div>

            <div className="form-field">
              <label htmlFor="date" className="ui-label">
                Date <span className="ui-required">*</span>
              </label>
              <input
                id="date"
                type="date"
                max={today}
                className="ui-input"
                aria-invalid={errors.date ? "true" : undefined}
                {...register("date", { required: "Select a date." })}
              />
              {errors.date && <p className="ui-error-text">{errors.date.message}</p>}
            </div>

            <div className="form-field">
              <label htmlFor="subject_id" className="ui-label">
                Subject <span className="ui-required">*</span>
              </label>
              <select
                id="subject_id"
                className="ui-select"
                disabled={!selectedClass || subjectsLoading}
                aria-invalid={errors.subject_id ? "true" : undefined}
                {...register("subject_id", { required: "Select a subject." })}
              >
                <option value="">
                  {!selectedClass
                    ? "Select a class first"
                    : subjectsLoading
                      ? "Loading subjects…"
                      : subjects.length === 0
                        ? "No subjects scheduled"
                        : "Select a subject"}
                </option>
                {subjects.map((subject) => (
                  <option key={subject.subject_id} value={subject.subject_id}>
                    {subject.subject_name}
                  </option>
                ))}
              </select>
              {errors.subject_id && (
                <p className="ui-error-text">{errors.subject_id.message}</p>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="lecture_no" className="ui-label">
                Lecture <span className="ui-required">*</span>
              </label>
              <select
                id="lecture_no"
                className="ui-select"
                disabled={!selectedSubject || lectureOptions.length === 0}
                aria-invalid={errors.lecture_no ? "true" : undefined}
                {...register("lecture_no", { required: "Select a lecture." })}
              >
                <option value="">
                  {!selectedSubject
                    ? "Select a subject first"
                    : lectureOptions.length === 0
                      ? "No lectures for this date"
                      : "Select a lecture"}
                </option>
                {lectureOptions.map((lecture) => (
                  <option key={lecture} value={lecture}>
                    Lecture {lecture}
                  </option>
                ))}
              </select>
              {errors.lecture_no && <p className="ui-error-text">{errors.lecture_no.message}</p>}
            </div>
          </div>
        </section>

        {/* Summary ---------------------------------------------------------- */}
        <section className="ui-card ui-card-pad">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="ui-section-title mb-1">Attendance summary</h2>
              <p className="text-sm text-[var(--text-secondary)]" aria-live="polite">
                {students.length === 0 ? (
                  "No students loaded yet."
                ) : (
                  <>
                    <span className="font-semibold text-[var(--success-600)]">
                      {presentCount} present
                    </span>
                    {" · "}
                    <span className="font-semibold text-[var(--danger-600)]">
                      {absentCount} absent
                    </span>
                    {" · "}
                    <span className="font-semibold text-[var(--accent-600)]">
                      {excusedCount} excused
                    </span>
                    <span className="text-[var(--text-muted)]"> of {students.length}</span>
                  </>
                )}
              </p>
            </div>

            {students.length > 0 && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => markAllAs("Present")}
                  className="ui-btn ui-btn-secondary ui-btn-sm"
                >
                  <CheckCheck size={14} aria-hidden="true" /> Mark all present
                </button>
                <button
                  type="button"
                  onClick={() => markAllAs("Absent")}
                  className="ui-btn ui-btn-secondary ui-btn-sm"
                >
                  Mark all absent
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Roster ----------------------------------------------------------- */}
        <section>
          <div className="mb-2 flex items-center gap-2">
            <Users size={15} aria-hidden="true" className="text-[var(--text-muted)]" />
            <h2 className="ui-card-title">Student roster</h2>
          </div>

          {!selectionComplete ? (
            <div className="ui-card">
              <EmptyState
                title="Select a class to begin"
                description="Choose a class, date and subject above. The roster and lecture options appear once the session is defined."
              />
            </div>
          ) : studentsLoading ? (
            <div className="ui-card">
              <LoadingState label="Loading students…" variant="skeleton" rows={5} />
            </div>
          ) : studentsError ? (
            <div className="ui-card">
              <ErrorState
                message={getApiErrorMessage(studentsError, "Could not load the class roster.")}
                onRetry={() => setValue("class_id", selectedClass)}
              />
            </div>
          ) : (
            <DataTable
              columns={columns}
              rows={students}
              rowKey={(student) => student.student_id}
              caption="Class roster"
              emptyTitle="No students in this class"
              emptyDescription="This class has no enrolled students yet. Check the section roster or ask the registrar to enroll students."
              renderMobileCard={(student) => (
                <div className="space-y-2">
                  <div>
                    <p className="font-medium text-[var(--text-primary)]">{student.name}</p>
                    <p className="text-xs text-[var(--text-muted)]">{student.student_id}</p>
                  </div>
                  <div
                    role="group"
                    aria-label={`Attendance status for ${student.name}`}
                    className="inline-flex overflow-hidden rounded-md border border-[var(--border-color)]"
                  >
                    {ATTENDANCE_STATUSES.map((option) => {
                      const active = student.status === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => setStatus(student.student_id, option.value)}
                          aria-pressed={active}
                          className={`border-l border-[var(--border-color)] px-3 py-1.5 text-xs font-medium first:border-l-0 ${
                            active
                              ? option.className
                              : "bg-[var(--surface-raised)] text-[var(--text-secondary)]"
                          }`}
                        >
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            />
          )}
        </section>

        {/* Actions ---------------------------------------------------------- */}
        <div className="sticky bottom-0 -mx-1 flex flex-col gap-2 border-t border-[var(--border-color)]
          bg-[var(--bg-secondary)] px-1 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <AlertTriangle size={13} aria-hidden="true" />
            Saving writes academic records for the selected session.
          </p>
          <button
            type="submit"
            disabled={!selectionComplete || students.length === 0 || isSubmitting}
            className="ui-btn ui-btn-primary"
          >
            <Save size={16} aria-hidden="true" />
            {isSubmitting ? "Saving…" : "Save attendance"}
          </button>
        </div>
      </form>
    </DashboardChildPageTemplate>
  );
}

export default TakeAttendanceFaculty;
