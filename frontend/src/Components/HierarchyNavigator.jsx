import { Calendar, Lock, CheckCircle2, Building2, Layers } from "lucide-react";
import { getTermLifecycleMeta } from "../utils/termLifecycleUi";

/**
 * Reusable Hierarchical Temporal & Scope Navigator:
 * Academic Year -> Semester Tabs -> Locked/Selectable College & Department -> Course & Section Tabs
 */
const HierarchyNavigator = ({
  years = [],
  selectedYear,
  onYearChange,
  semesters = [],
  selectedSemesterId,
  onSemesterChange,
  lockedCollegeLabel = null,
  lockedDepartmentLabel = null,
  sections = [],
  selectedSectionId = null,
  onSectionChange = null,
}) => {
  const activeSemester = semesters.find(
    (s) => String(s.semester_id) === String(selectedSemesterId)
  );
  const termMeta = getTermLifecycleMeta(activeSemester);
  const isEditable = termMeta.isEditable;

  return (
    <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-4 space-y-3">
      {/* Row 1: Academic Year + Semester Tabs + Status Badge */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
            <Calendar size={14} />
            <span>Year:</span>
          </div>
          <select
            aria-label="Academic Year"
            value={selectedYear || ""}
            onChange={(e) => onYearChange?.(e.target.value)}
            className="text-xs font-medium px-2.5 py-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] text-[var(--text-primary)]"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap items-center gap-1.5 ml-1">
            {semesters.map((sem) => {
              const selected = String(sem.semester_id) === String(selectedSemesterId);
              return (
                <button
                  key={sem.semester_id}
                  type="button"
                  onClick={() => onSemesterChange?.(sem.semester_id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition flex items-center gap-1.5 ${
                    selected
                      ? "bg-blue-600 text-white shadow-sm"
                      : "bg-[var(--bg-primary)] text-[var(--text-primary)] border border-[var(--border-color)] hover:bg-[var(--bg-hover)]"
                  }`}
                >
                  <span>{sem.term}</span>
                  {sem.is_active ? (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" title="Active Term" />
                  ) : (
                    <Lock size={11} className="opacity-70" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Status & Locked Scope Badges */}
        <div className="flex flex-wrap items-center gap-2">
          {lockedCollegeLabel && (
            <span className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
              <Building2 size={12} />
              {lockedCollegeLabel}
            </span>
          )}
          {lockedDepartmentLabel && (
            <span className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
              <Layers size={12} />
              {lockedDepartmentLabel}
            </span>
          )}
          {activeSemester && (
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border ${termMeta.badgeClass}`}
            >
              {isEditable ? <CheckCircle2 size={13} /> : <Lock size={13} />}
              {termMeta.label}
            </span>
          )}
        </div>
      </div>

      {/* Row 2: Multi-Section Tabs (if provided) */}
      {sections.length > 0 && onSectionChange && (
        <div className="pt-2 border-t border-[var(--border-color)] flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-[var(--text-muted)] mr-1">
            Assigned Sections:
          </span>
          {sections.map((sec) => {
            const active = String(sec.section_id) === String(selectedSectionId);
            return (
              <button
                key={sec.section_id}
                type="button"
                onClick={() => onSectionChange(sec.section_id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  active
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "bg-[var(--bg-primary)] text-[var(--text-primary)] border border-[var(--border-color)] hover:bg-[var(--bg-hover)]"
                }`}
              >
                {sec.Subject?.subject_id || sec.subject_id} — {sec.Subject?.subject_name || ""} (Sec {sec.section_code})
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default HierarchyNavigator;
