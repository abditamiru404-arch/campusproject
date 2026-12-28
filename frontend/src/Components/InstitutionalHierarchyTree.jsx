import { useEffect, useState } from "react";
import api from "../api/axios";
import {
  Landmark,
  Building2,
  ShieldCheck,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Users,
  CalendarDays,
} from "lucide-react";
import { getApiErrorMessage } from "../utils/apiError.js";

/**
 * Live Visual Institutional Hierarchy Explorer:
 * University -> Colleges (Dean + Registrars) -> Departments (Head) -> Sections
 */
const InstitutionalHierarchyTree = ({ scopedCollegeId = null }) => {
  const [colleges, setColleges] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [registrars, setRegistrars] = useState([]);
  const [sections, setSections] = useState([]);
  const [semesters, setSemesters] = useState([]);
  const [expandedColleges, setExpandedColleges] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadHierarchy = async () => {
    setLoading(true);
    setError("");
    try {
      const [colRes, deptRes, regRes, secRes, semRes] = await Promise.all([
        api.get("/api/colleges").catch(() => ({ data: { data: [] } })),
        api.get("/api/departments").catch(() => ({ data: { data: [] } })),
        api.get("/api/registrars").catch(() => ({ data: { data: [] } })),
        api.get("/api/sections").catch(() => ({ data: { data: [] } })),
        api.get("/api/semesters").catch(() => ({ data: { data: [] } })),
      ]);

      let colList = colRes.data?.data || [];
      if (scopedCollegeId) {
        colList = colList.filter((c) => c.college_id === scopedCollegeId);
      }
      setColleges(colList);
      setDepartments(deptRes.data?.data || []);
      setRegistrars(regRes.data?.data || []);
      setSections(secRes.data?.data || []);
      setSemesters(semRes.data?.data || []);

      const initialExpanded = {};
      for (const c of colList) initialExpanded[c.college_id] = true;
      setExpandedColleges(initialExpanded);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load institutional hierarchy"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHierarchy();
  }, [scopedCollegeId]);

  const toggleCollege = (collegeId) => {
    setExpandedColleges((prev) => ({ ...prev, [collegeId]: !prev[collegeId] }));
  };

  const activeTerm = semesters.find((s) => s.is_active);
  const centralRegistrars = registrars.filter((r) => r.scope_type === "CENTRAL");

  if (loading) {
    return (
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-6 text-center text-sm text-[var(--text-muted)]">
        Loading live institutional hierarchy...
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="p-4 rounded-xl bg-red-50 text-red-700 text-sm flex justify-between items-center">
        <span>{error}</span>
        <button onClick={loadHierarchy} className="underline text-xs font-semibold">
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-5 space-y-4">
      {/* Root University Node */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-[var(--border-color)]">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
            <Landmark size={20} />
          </div>
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              Haramaya University — Live Institutional Hierarchy
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              University → College → Registrar → Department → Course Sections
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {activeTerm && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
              <CalendarDays size={12} />
              {activeTerm.academic_year} · {activeTerm.term}
            </span>
          )}
          {!scopedCollegeId && centralRegistrars.length > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
              <ShieldCheck size={12} />
              Central Registrar: {centralRegistrars.map((r) => r.full_name).join(", ")}
            </span>
          )}
        </div>
      </div>

      {colleges.length === 0 ? (
        <div className="p-6 text-center text-sm text-[var(--text-muted)]">
          No colleges found in this scope.
        </div>
      ) : (
        <div className="space-y-3">
          {colleges.map((col) => {
            const isExpanded = Boolean(expandedColleges[col.college_id]);
            const colDepts = departments.filter((d) => d.college_id === col.college_id);
            const colRegs = registrars.filter(
              (r) => r.scope_type === "COLLEGE" && r.college_id === col.college_id
            );

            return (
              <div
                key={col.college_id}
                className="border border-[var(--border-color)] rounded-xl overflow-hidden bg-[var(--bg-primary)]"
              >
                {/* College Header */}
                <button
                  type="button"
                  onClick={() => toggleCollege(col.college_id)}
                  className="w-full px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-[var(--bg-hover)] transition"
                >
                  <div className="flex items-center gap-2.5">
                    {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                    <Landmark size={16} className="text-blue-600" />
                    <span className="font-semibold text-sm text-[var(--text-primary)]">
                      {col.college_name} ({col.college_id})
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {col.Dean?.name && (
                      <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-700">
                        Dean: {col.Dean.name}
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">
                      Registrar: {colRegs.length ? colRegs.map((r) => r.full_name).join(", ") : "Unassigned"}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700">
                      {colDepts.length} Departments
                    </span>
                  </div>
                </button>

                {/* Departments inside College */}
                {isExpanded && (
                  <div className="px-4 pb-4 pt-2 border-t border-[var(--border-color)] space-y-2.5">
                    {colDepts.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)] pl-6">
                        No departments assigned to this college yet.
                      </p>
                    ) : (
                      colDepts.map((dept) => {
                        const deptSections = sections.filter(
                          (s) => s.Subject?.course_id === dept.department_id || s.subject_id?.startsWith(dept.department_id)
                        );
                        return (
                          <div
                            key={dept.department_id}
                            className="ml-4 pl-4 border-l-2 border-indigo-300 space-y-1.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <Building2 size={14} className="text-indigo-600" />
                                <span className="text-sm font-medium text-[var(--text-primary)]">
                                  {dept.department_name} ({dept.department_id})
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
                                  <Users size={11} />
                                  Head:{" "}
                                  {dept.DepartmentHead?.name || dept.head_faculty_id || "Unassigned"}
                                </span>
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                                  <BookOpen size={11} />
                                  {deptSections.length} Sections
                                </span>
                              </div>
                            </div>

                            {deptSections.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {deptSections.slice(0, 6).map((sec) => (
                                  <span
                                    key={sec.section_id}
                                    className="text-[11px] px-2 py-0.5 rounded border border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-muted)]"
                                  >
                                    {sec.Subject?.subject_id || sec.subject_id} (Sec {sec.section_code}) ·{" "}
                                    {sec.enrolled_count}/{sec.capacity}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default InstitutionalHierarchyTree;
