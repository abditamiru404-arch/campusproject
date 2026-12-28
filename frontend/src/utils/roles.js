/**
 * Role normalisation — one vocabulary for the whole frontend.
 *
 * The backend issues role names from `roles.role_name` and the legacy codebase
 * mixes casings (`Faculty` vs `faculty`, `DepartmentHead` vs `department_head`)
 * plus three registrar variants. Every frontend guard used to re-implement its
 * own string comparison, which is why `allowedRole="Registrar"` rejected
 * `central_registrar` users and registrar/department-head accounts could end up
 * with an empty navigation.
 *
 * `normalizeRole` collapses all of them into a stable canonical form. Keep this
 * list in sync with `backend/src/middleware/scopeMiddleware.js`.
 */

export const ROLES = {
  ADMIN: "admin",
  CENTRAL_REGISTRAR: "central_registrar",
  COLLEGE_REGISTRAR: "college_registrar",
  REGISTRAR: "registrar",
  DEPARTMENT_HEAD: "department_head",
  FACULTY: "faculty",
  STUDENT: "student",
  // Cost-sharing module: the backend authorises this role to manage agreements
  // and clearance (`MANAGER_ROLES` in costSharingController). No account holds
  // it in the seeded data yet, so the panel is reachable only once one exists.
  FINANCE_OFFICER: "finance_officer",
};

const ALIASES = {
  admin: ROLES.ADMIN,
  administrator: ROLES.ADMIN,
  registrar: ROLES.REGISTRAR,
  central_registrar: ROLES.CENTRAL_REGISTRAR,
  centralregistrar: ROLES.CENTRAL_REGISTRAR,
  college_registrar: ROLES.COLLEGE_REGISTRAR,
  collegeregistrar: ROLES.COLLEGE_REGISTRAR,
  departmenthead: ROLES.DEPARTMENT_HEAD,
  department_head: ROLES.DEPARTMENT_HEAD,
  depthead: ROLES.DEPARTMENT_HEAD,
  faculty: ROLES.FACULTY,
  instructor: ROLES.FACULTY,
  teacher: ROLES.FACULTY,
  student: ROLES.STUDENT,
  finance_officer: ROLES.FINANCE_OFFICER,
  financeofficer: ROLES.FINANCE_OFFICER,
  finance: ROLES.FINANCE_OFFICER,
};

/**
 * Canonical lowercase role key, or "" when the input is unknown.
 * @param {unknown} role
 * @returns {string}
 */
export const normalizeRole = (role) => {
  if (!role) return "";
  const key = String(role).trim().toLowerCase().replace(/[\s-]+/g, "_");
  return ALIASES[key] || ALIASES[key.replace(/_/g, "")] || key;
};

/** Human-readable label for any role variant. */
export const getRoleLabel = (role) => {
  switch (normalizeRole(role)) {
    case ROLES.ADMIN:
      return "System Administrator";
    case ROLES.CENTRAL_REGISTRAR:
      return "Central Registrar";
    case ROLES.COLLEGE_REGISTRAR:
      return "College Registrar";
    case ROLES.REGISTRAR:
      return "Registrar";
    case ROLES.DEPARTMENT_HEAD:
      return "Department Head";
    case ROLES.FACULTY:
      return "Faculty / Instructor";
    case ROLES.STUDENT:
      return "Student";
    case ROLES.FINANCE_OFFICER:
      return "Finance Officer";
    default:
      return "User";
  }
};

/**
 * True when `role` satisfies any entry of `allowed` (array or single value).
 *
 * The three registrar scopes share one panel (`/registrar/dashboard`), which is
 * guarded with `allowedRole="Registrar"`; `central_registrar` and
 * `college_registrar` therefore have to satisfy it, exactly as
 * `REGISTRAR_ALIASES` does on the backend. Without this they were bounced to
 * /unauthorized even though their API calls were authorised.
 */
export const roleMatches = (role, allowed) => {
  if (!allowed) return true;
  const list = Array.isArray(allowed) ? allowed : [allowed];
  if (list.length === 0) return true;
  const current = normalizeRole(role);
  return list.some((entry) => {
    const required = normalizeRole(entry);
    if (required === current) return true;
    return REGISTRAR_FAMILY.has(required) && REGISTRAR_FAMILY.has(current);
  });
};

const REGISTRAR_FAMILY = new Set([
  ROLES.REGISTRAR,
  ROLES.CENTRAL_REGISTRAR,
  ROLES.COLLEGE_REGISTRAR,
]);

/** Grouping helpers used by navigation and guards. */
export const isRegistrarRole = (role) =>
  [
    ROLES.REGISTRAR,
    ROLES.CENTRAL_REGISTRAR,
    ROLES.COLLEGE_REGISTRAR,
  ].includes(normalizeRole(role));

export const isFacultyRole = (role) => normalizeRole(role) === ROLES.FACULTY;

export const isStudentRole = (role) => normalizeRole(role) === ROLES.STUDENT;

export const isFinanceRole = (role) => normalizeRole(role) === ROLES.FINANCE_OFFICER;

/**
 * Dashboard landing path per role — mirrors `roleRedirectMap` in
 * `backend/src/controllers/authControllers.js`.
 */
export const getDashboardPath = (role) => {
  switch (normalizeRole(role)) {
    case ROLES.ADMIN:
      return "/admin/Dashboard";
    case ROLES.CENTRAL_REGISTRAR:
    case ROLES.COLLEGE_REGISTRAR:
    case ROLES.REGISTRAR:
      return "/registrar/dashboard";
    case ROLES.DEPARTMENT_HEAD:
      return "/department-head/dashboard";
    case ROLES.FACULTY:
      return "/faculty/dashboard";
    case ROLES.STUDENT:
      return "/student/dashboard";
    case ROLES.FINANCE_OFFICER:
      return "/finance/dashboard";
    default:
      return "/LoginPage";
  }
};

/** Profile / credentials page per role. */
export const getProfilePath = (role) => {
  switch (normalizeRole(role)) {
    case ROLES.ADMIN:
      return "/admin/Dashboard/ManageProfileAdmin";
    case ROLES.CENTRAL_REGISTRAR:
    case ROLES.COLLEGE_REGISTRAR:
    case ROLES.REGISTRAR:
      return "/registrar/dashboard/ChangeCredentials";
    case ROLES.DEPARTMENT_HEAD:
      return "/department-head/dashboard/ChangeCredentials";
    case ROLES.FACULTY:
      return "/faculty/dashboard/ChangeCredentials";
    case ROLES.STUDENT:
      return "/student/dashboard/ManageProfileStudent";
    case ROLES.FINANCE_OFFICER:
      return "/finance/dashboard/ChangeCredentials";
    default:
      return "/LoginPage";
  }
};
