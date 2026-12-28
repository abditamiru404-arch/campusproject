import { Calendar, Lock, CheckCircle2, Building2, Layers, BookOpen } from "lucide-react";
import { getTermLifecycleMeta } from "../utils/termLifecycleUi";

/**
 * Interactive Two-Axis Hierarchy Tab Explorer (Never Dropdown-Only):
 * Temporal Axis: Academic Year Tabs -> Semester Tabs
 * Structural Axis: College Tabs (or Locked) -> Department Tabs (or Locked) -> Section Tabs
 */
const TabRow = ({ label, icon: Icon, children }) => (
  <div className="flex flex-wrap items-center gap-2 pt-2 first:pt-0 border-t first:border-t-0 border-[var(--border-color)]">
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] min-w-[110px]">
      {Icon && <Icon size={13} />}
      {label}:
    </span>
    <div className="flex flex-wrap gap-1.5 flex-1">{children}</div>
  </div>
);

const TabPill = ({ active, onClick, children, locked = false }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={locked}
    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition inline-flex items-center gap-1.5 ${
      locked
        ? "bg-slate-100 text-slate-700 border border-slate-200 cursor-default"
        : active
          ? "bg-blue-600 text-white shadow-sm"
          : "bg-[var(--bg-primary)] text-[var(--text-primary)] border border-[var(--border-color)] hover:bg-[var(--bg-hover)]"
    }`}
  >
    {locked && <Lock size={11} />}
    {children}
  </button>
);

const HierarchyExplorer = ({
  years = [],
  selectedYear,
  onYearChange,
  semesters = [],
  selectedSemesterId,
  onSemesterChange,
  colleges = [],
  selectedCollegeId,
  onCollegeChange,
  lockedCollegeName = null,
  departments = [],
  selectedDepartmentId,
  onDepartmentChange,
  lockedDepartmentName = null,
  sections = [],
  selectedSectionId,
  onSectionChange,
}) => {
  const activeSemester = semesters.find(
    (s) => String(s.semester_id || s.term_id) === String(selectedSemesterId)
  );
  const termMeta = getTermLifecycleMeta(activeSemester);

  return (
    <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-4 space-y-2.5">
      {/* Row 1: Academic Year Tabs + Term Status Badge */}
      {years.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TabRow label="Academic Year" icon={Calendar}>
            {years.map((yr) => (
              <TabPill
                key={yr}
                active={yr === selectedYear}
                onClick={() => onYearChange?.(yr)}
              >
                {yr}
              </TabPill>
            ))}
          </TabRow>
          {activeSemester && (
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border ${termMeta.badgeClass}`}
            >
              {termMeta.isEditable ? <CheckCircle2 size={13} /> : <Lock size={13} />}
              {termMeta.label}
            </span>
          )}
        </div>
      )}

      {/* Row 2: Semester / Term Tabs */}
      {semesters.length > 0 && (
        <TabRow label="Semester" icon={Calendar}>
          {semesters.map((sem) => {
            const id = sem.semester_id || sem.term_id;
            const meta = getTermLifecycleMeta(sem);
            return (
              <TabPill
                key={id}
                active={String(id) === String(selectedSemesterId)}
                onClick={() => onSemesterChange?.(id)}
              >
                <span>{sem.term_name || sem.term}</span>
                {!meta.isEditable && <Lock size={11} className="opacity-75" />}
              </TabPill>
            );
          })}
        </TabRow>
      )}

      {/* Row 3: College Tabs (or Locked College Pill) */}
      {(lockedCollegeName || colleges.length > 0) && (
        <TabRow label="College" icon={Building2}>
          {lockedCollegeName ? (
            <TabPill locked>{lockedCollegeName}</TabPill>
          ) : (
            <>
              <TabPill
                active={!selectedCollegeId}
                onClick={() => onCollegeChange?.("")}
              >
                All Colleges
              </TabPill>
              {colleges.map((col) => (
                <TabPill
                  key={col.college_id}
                  active={String(col.college_id) === String(selectedCollegeId)}
                  onClick={() => onCollegeChange?.(col.college_id)}
                >
                  {col.college_name}
                </TabPill>
              ))}
            </>
          )}
        </TabRow>
      )}

      {/* Row 4: Department Tabs (or Locked Department Pill) */}
      {(lockedDepartmentName || departments.length > 0) && (
        <TabRow label="Department" icon={Layers}>
          {lockedDepartmentName ? (
            <TabPill locked>{lockedDepartmentName}</TabPill>
          ) : (
            <>
              <TabPill
                active={!selectedDepartmentId}
                onClick={() => onDepartmentChange?.("")}
              >
                All Departments
              </TabPill>
              {departments.map((dept) => (
                <TabPill
                  key={dept.department_id}
                  active={String(dept.department_id) === String(selectedDepartmentId)}
                  onClick={() => onDepartmentChange?.(dept.department_id)}
                >
                  {dept.department_name}
                </TabPill>
              ))}
            </>
          )}
        </TabRow>
      )}

      {/* Row 5: Class Section Tabs */}
      {sections.length > 0 && onSectionChange && (
        <TabRow label="Section" icon={BookOpen}>
          {sections.map((sec) => (
            <TabPill
              key={sec.section_id}
              active={String(sec.section_id) === String(selectedSectionId)}
              onClick={() => onSectionChange(sec.section_id)}
            >
              {sec.Subject?.subject_name || sec.Course?.course_title || sec.subject_id} (Sec {sec.section_code})
            </TabPill>
          ))}
        </TabRow>
      )}
    </div>
  );
};

export default HierarchyExplorer;
