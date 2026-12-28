import { assertTermAllowsMutation } from "../policies/lifecyclePolicy.js";

const REGISTRAR_ALIASES = new Set(["Registrar", "central_registrar", "college_registrar"]);
const DEPARTMENT_HEAD_ALIASES = new Set(["DepartmentHead", "department_head"]);
const FACULTY_ALIASES = new Set(["Faculty", "faculty"]);

export const isCentralRegistrar = (user) => {
  if (!user) return false;
  if (user.role === "central_registrar") return true;
  return user.role === "Registrar" && user.scope_type === "CENTRAL";
};

export const isCollegeRegistrar = (user) => {
  if (!user) return false;
  if (user.role === "college_registrar") return true;
  return user.role === "Registrar" && user.scope_type !== "CENTRAL";
};

export const isDepartmentHead = (user) => {
  if (!user) return false;
  return DEPARTMENT_HEAD_ALIASES.has(user.role) || Boolean(user.is_department_head);
};

export const isFacultyUser = (user) => {
  if (!user) return false;
  return FACULTY_ALIASES.has(user.role) || DEPARTMENT_HEAD_ALIASES.has(user.role);
};

export const requireRoles = (...allowedRoles) => (req, res, next) => {
  const userRole = req.user?.role;
  const isAllowed =
    Boolean(userRole) &&
    (allowedRoles.includes(userRole) ||
      (allowedRoles.includes("Registrar") && REGISTRAR_ALIASES.has(userRole)) ||
      (allowedRoles.includes("DepartmentHead") && isDepartmentHead(req.user)) ||
      (allowedRoles.includes("Faculty") && isFacultyUser(req.user)));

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

  if (user.role === "Admin" || isCentralRegistrar(user)) {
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

  return user.college_id || requestedCollegeId || null;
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

  if (user.role === "Admin") {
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
  if (!facultyId || !section || section.faculty_id !== facultyId) {
    const err = new Error("Access denied: you are not the assigned instructor for this section");
    err.statusCode = 403;
    throw err;
  }
};

/**
 * Enforces that only an authenticated Student can access self-service routes,
 * and rejects any attempt to access another student's student_id with 403.
 */
export const requireStudentSelf = (req, res, next) => {
  if (!req.user || req.user.role !== "Student") {
    return res.status(403).json({
      success: false,
      code: "FORBIDDEN_ROLE",
      message: "Access denied. Student role required.",
    });
  }
  const requestedId = req.params?.studentId || req.query?.student_id || null;
  if (requestedId && req.user.student_id && requestedId !== req.user.student_id) {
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

    const faculty = await Faculty.findOne({
      where: { user_id: req.user.uid },
      attributes: ["faculty_id", "name", "course_id"],
    });

    if (!faculty || faculty.faculty_id !== section.faculty_id) {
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
