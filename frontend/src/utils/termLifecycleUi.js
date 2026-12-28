/**
 * Phase 2: Frontend Lifecycle Badge & Read-Only Guard Contract
 * Consistent human-readable status descriptors and disabled-action explanations across all dashboards.
 */

export const getTermLifecycleMeta = (term) => {
  if (!term) {
    return {
      status: "closed",
      isEditable: false,
      label: "Closed · Read-Only Archive",
      shortLabel: "Read-Only",
      badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
      bannerText:
        "Closed Semester (Read-Only Archive): Historical records are permanently preserved and cannot be modified.",
    };
  }

  const status = term.status || (term.is_active ? "active" : "closed");

  if (status === "active" || term.is_active) {
    return {
      status: "active",
      isEditable: true,
      registrationOpen: Boolean(term.registration_open),
      label: term.registration_open ? "Active · Registration Open" : "Active · Editable",
      shortLabel: "Active",
      badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
      bannerText: null,
    };
  }

  if (status === "upcoming") {
    return {
      status: "upcoming",
      isEditable: false,
      label: "Upcoming · Planning Only",
      shortLabel: "Upcoming",
      badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
      bannerText:
        "Upcoming Semester: Course sections may be planned by authorized staff, but live grading and attendance are locked until activation.",
    };
  }

  return {
    status: "closed",
    isEditable: false,
    label: "Closed · Read-Only Archive",
    shortLabel: "Read-Only",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    bannerText:
      "Closed Semester (Read-Only Archive): This term has ended. Historical rosters, assessments, marks, attendance, and GPA summaries are read-only.",
  };
};

export const getStudentStatusMeta = (status) => {
  const normalized = (status || "active").toLowerCase();
  const map = {
    active: { label: "Active", badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200" },
    probation: { label: "Academic Probation", badgeClass: "bg-amber-50 text-amber-800 border-amber-200" },
    suspended: { label: "Suspended", badgeClass: "bg-red-50 text-red-700 border-red-200" },
    withdrawn: { label: "Withdrawn", badgeClass: "bg-slate-100 text-slate-700 border-slate-200" },
    graduated: { label: "Graduated", badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  };
  return map[normalized] || { label: normalized, badgeClass: "bg-gray-100 text-gray-700 border-gray-200" };
};

export const getEnrollmentActionGuard = ({
  term,
  studentStatus = "active",
  isAlreadyEnrolled = false,
  isFull = false,
  missingPrereq = null,
}) => {
  const termMeta = getTermLifecycleMeta(term);
  if (!termMeta.isEditable) {
    return { allowed: false, reason: "Term is closed or not active for registration" };
  }
  if (term?.registration_open === false) {
    return { allowed: false, reason: "Registration window closed" };
  }
  if (["suspended", "withdrawn", "graduated"].includes((studentStatus || "").toLowerCase())) {
    return { allowed: false, reason: `Ineligible (${studentStatus} standing)` };
  }
  if (isAlreadyEnrolled) {
    return { allowed: false, reason: "Already Enrolled" };
  }
  if (isFull) {
    return { allowed: false, reason: "Section Full" };
  }
  if (missingPrereq) {
    return { allowed: false, reason: `Prerequisite Required (${missingPrereq})` };
  }
  return { allowed: true, reason: null };
};
