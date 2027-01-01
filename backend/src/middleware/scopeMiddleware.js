import { assertTermAllowsMutation } from "../policies/lifecyclePolicy.js";

const roleKey = (role) => String(role || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
const roleOf = (user) => (typeof user === "string" ? user : user?.role);
const REGISTRAR_ALIASES = new Set(["registrar", "central_registrar", "college_registrar", "centralregistrar", "collegeregistrar"]);
const DEPARTMENT_HEAD_ALIASES = new Set(["departmenthead", "department_head", "depthead"]);
const FACULTY_ALIASES = new Set(["faculty", "instructor", "teacher"]);
const ADMIN_ALIASES = new Set(["admin", "administrator"]);
const STUDENT_ALIASES = new Set(["student"]);
const FINANCE_ALIASES = new Set(["finance", "financeofficer", "finance_officer"]);

export const isAdminUser = (user) => Boolean(user && ADMIN_ALIASES.has(roleKey(roleOf(user))));
export const isStudentUser = (user) => Boolean(user && STUDENT_ALIASES.has(roleKey(roleOf(user))));
export const isRegistrarUser = (user) => Boolean(user && REGISTRAR_ALIASES.has(roleKey(roleOf(user))));
export const isFinanceUser = (user) => Boolean(user && FINANCE_ALIASES.has(roleKey(roleOf(user))));

export const isCentralRegistrar = (user) => {
  if (!user) return false;
  const role = roleKey(roleOf(user));
  if (["central_registrar", "centralregistrar"].includes(role)) return true;
  return role === "registrar" && String(user.scope_type || "").toUpperCase() === "CENTRAL";
};

export const isCollegeRegistrar = (user) => {
  if (!user) return false;
  const role = roleKey(roleOf(user));
  if (["college_registrar", "collegeregistrar"].includes(role)) return true;
  return role === "registrar" && String(user.scope_type || "").toUpperCase() !== "CENTRAL";
};

export const isDepartmentHead = (user) => {
  if (!user) return false;
  const role = roleKey(roleOf(user));
  return DEPARTMENT_HEAD_ALIASES.has(role)
    || (FACULTY_ALIASES.has(role) && Boolean(user?.is_department_head));
};

export const isFacultyUser = (user) => {
  if (!user) return false;
  return FACULTY_ALIASES.has(roleKey(roleOf(user))) || isDepartmentHead(user);
};

const matchesAllowedRole = (allowedRole, user) => {
  const allowed = roleKey(allowedRole);
  if (allowed === "admin" || allowed === "administrator") return isAdminUser(user);
  if (allowed === "registrar") return isRegistrarUser(user);
  if (["central_registrar", "centralregistrar"].includes(allowed)) return isCentralRegistrar(user);
  if (["college_registrar", "collegeregistrar"].includes(allowed)) return isCollegeRegistrar(user);
  if (DEPARTMENT_HEAD_ALIASES.has(allowed)) return isDepartmentHead(user);
  if (FACULTY_ALIASES.has(allowed)) return isFacultyUser(user);
  if (allowed === "student") return isStudentUser(user);
  if (FINANCE_ALIASES.has(allowed)) return isFinanceUser(user);
  return Boolean(roleOf(user)) && roleKey(roleOf(user)) === allowed;
};

export const hasAllowedRole = (user, allowedRoles) =>
  allowedRoles.some((role) => matchesAllowedRole(role, user));

export const requireRoles = (...allowedRoles) => (req, res, next) => {
  const isAllowed = hasAllowedRole(req.user, allowedRoles);

  if (!isAllowed) {
    return res.status(403).json({
      success: false,
      code: "FORBIDDEN_ROLE",
      message: `Access denied. Allowed roles: ${allowedRoles.join(", ")}`,
    });
  }
  next();
};

/**
 * Returns null if user has university-wide scope (Admin or Central Registrar),
 * or the restricted college_id for a College Registrar.
 * Throws 403 error object if a College Registrar lacks a college_id or requests another college.
 */
export const resolveCollegeScope = (user, requestedCollegeId = null) => {
  if (!user) {
    const err = new Error("Authentication required");
    err.statusCode = 401;
    throw err;
  }

  if (isAdminUser(user) || isCentralRegistrar(user)) {
    return requestedCollegeId || null;
  }

  if (isCollegeRegistrar(user)) {
    if (!user.college_id) {
      const err = new Error("College Registrar account has no assigned college_id");
      err.statusCode = 403;
      throw err;
    }
    if (requestedCollegeId && requestedCollegeId !== user.college_id) {
      const err = new Error(`Access denied: your registrar scope is restricted to college ${user.college_id}`);
      err.statusCode = 403;
      throw err;
    }
    return user.college_id;
  }

  // Other roles may have a college attached to their profile, but they must
  // never be able to choose an arbitrary college through a query parameter.
  // University-wide roles are handled above; restricted registrars are handled
  // by the branch above as well.
  return user.college_id || null;
};

/**
 * Express middleware enforcing Central vs. College Registrar scope on incoming requests.
 */
export const requireCollegeScope = (req, res, next) => {
  try {
    const requestedCollegeId = req.query?.college_id || req.body?.college_id || null;
    req.resolvedCollegeId = resolveCollegeScope(req.user, requestedCollegeId);
    next();
  } catch (err) {
    return res.status(err.statusCode || 403).json({
      success: false,
      code: err.statusCode === 401 ? "UNAUTHORIZED" : "FORBIDDEN_COLLEGE_SCOPE",
      message: err.message,
    });
  }
};

/**
 * Returns null if Admin, or the restricted department_id for a Department Head.
 * Throws 403 if a Department Head lacks a department_id or requests another department.
 */
export const resolveDepartmentScope = (user, requestedDepartmentId = null) => {
  if (!user) {
    const err = new Error("Authentication required");
    err.statusCode = 401;
    throw err;
  }

  if (isAdminUser(user)) {
    return requestedDepartmentId || null;
  }

  if (isDepartmentHead(user)) {
    const assignedDeptId = user.head_department_id || user.department_id || user.course_id || null;
    if (!assignedDeptId) {
      const err = new Error("Department Head account has no assigned department_id");
      err.statusCode = 403;
      throw err;
    }
    if (requestedDepartmentId && requestedDepartmentId !== assignedDeptId) {
      const err = new Error(`Access denied: your department head scope is restricted to ${assignedDeptId}`);
      err.statusCode = 403;
      throw err;
    }
    return assignedDeptId;
  }

  const err = new Error("Access denied: Department Head role required");
  err.statusCode = 403;
  throw err;
};

/**
 * Express middleware enforcing single-department isolation for Department Head routes.
 */
export const requireDepartmentHeadScope = (req, res, next) => {
  try {
    const requestedDepartmentId =
      req.query?.department_id || req.body?.department_id || req.params?.departmentId || null;
    req.resolvedDepartmentId = resolveDepartmentScope(req.user, requestedDepartmentId);
    next();
  } catch (err) {
    return res.status(err.statusCode || 403).json({
      success: false,
      code: err.statusCode === 401 ? "UNAUTHORIZED" : "FORBIDDEN_DEPARTMENT_SCOPE",
      message: err.message,
    });
  }
};

/**
 * Verifies that a Faculty / Instructor is assigned to the target section.
 */
export const assertSectionInstructor = (facultyId, section) => {
  if (!facultyId || !section || String(section.faculty_id) !== String(facultyId)) {
    const err = new Error("Access denied: you are not the assigned instructor for this section");
    err.statusCode = 403;
    throw err;
  }
};

/**
 * Enforces that only an authenticated Student can access self-service routes,
 * and rejects any attempt to access another student's student_id with 403.
 */
export const requireStudentSelf = async (req, res, next) => {
  if (!isStudentUser(req.user)) {
    return res.status(403).json({
      success: false,
      code: "FORBIDDEN_ROLE",
      message: "Access denied. Student role required.",
    });
  }
  const requestedId = req.params?.studentId || req.query?.student_id || null;
  let studentId = req.user.student_id;
  if (!studentId) {
    // Older JWTs did not carry student_id. Resolve it instead of treating a
    // missing claim as permission to read an arbitrary student's records.
    try {
      const { Student } = await import("../model/Student.js");
      const student = await Student.findOne({
        where: { user_id: req.user.uid },
        attributes: ["student_id"],
      });
      studentId = student?.student_id || null;
      req.user.student_id = studentId;
    } catch (error) {
      return res.status(500).json({ success: false, message: "Unable to verify student access" });
    }
  }
  if (requestedId && String(requestedId) !== String(studentId || "")) {
    return res.status(403).json({
      success: false,
      code: "FORBIDDEN_STUDENT_SCOPE",
      message: "Access denied: you can only access your own academic records.",
    });
  }
  next();
};

/**
 * Pure helper: rejects write HTTP methods when a semester is closed (is_active === false).
 */
export const assertActiveTermForWrite = (method, isActive) => {
  const isReadOnlyMethod = method === "GET" || method === "HEAD" || method === "OPTIONS";
  if (isReadOnlyMethod) return true;
  return assertTermAllowsMutation({ is_active: Boolean(isActive), status: isActive ? "active" : "closed" }, "GRADING");
};

/**
 * Verifies that the authenticated teacher owns the target CourseSection
 * AND enforces read-only lock for closed semesters on write requests.
 */
export const verifyTeacherSectionAccess = ({ CourseSection, Semester, Subject, Faculty }) => async (req, res, next) => {
  try {
    const sectionId = req.params?.sectionId || req.body?.section_id;
    if (!sectionId) {
      return res.status(400).json({ success: false, message: "sectionId is required" });
    }

    const section = await CourseSection.findByPk(sectionId, {
      include: [
        { model: Semester, attributes: ["semester_id", "academic_year", "term", "is_active"] },
        { model: Subject, attributes: ["subject_id", "subject_name", "credit", "course_id"] },
      ],
    });

    if (!section) {
      return res.status(404).json({ success: false, message: "Course section not found" });
    }

    // Administrators may use the section workspace without a faculty profile;
    // faculty must still be the instructor assigned to this exact section.
    const isAdmin = isAdminUser(req.user);
    const faculty = isAdmin
      ? null
      : await Faculty.findOne({
          where: { user_id: req.user.uid },
          attributes: ["faculty_id", "name", "course_id"],
        });

    if (!isAdmin && (!faculty || faculty.faculty_id !== section.faculty_id)) {
      return res.status(403).json({
        success: false,
        code: "FORBIDDEN_SECTION_SCOPE",
        message: "Access denied: you are not the assigned instructor for this section",
      });
    }

    assertActiveTermForWrite(req.method, Boolean(section.Semester?.is_active));

    req.section = section;
    req.faculty = faculty;
    next();
  } catch (err) {
    return res.status(err.statusCode || 403).json({
      success: false,
      code: err.code || "FORBIDDEN_SECTION_ACCESS",
      message: err.message,
    });
  }
};
