import bcrypt from "bcrypt";
import crypto from "crypto";
import {
  sequelize,
  Registrar,
  User,
  Role,
  College,
  Department,
  Student,
  CourseSection,
  Enrollment,
  Subject,
  Semester,
  Attendance,
  SemesterResult,
  SubjectPrerequisite,
  AuditLog,
  Course,
} from "../model/index.js";
import { Op } from "sequelize";
import { resolveCollegeScope } from "../middleware/scopeMiddleware.js";

const scopeError = (message, statusCode = 403) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

/** Return the department ids that a restricted registrar is allowed to see. */
const getDepartmentIdsForCollege = async (collegeId, transaction = null) => {
  const departments = await Department.findAll({
    where: { college_id: collegeId },
    attributes: ["department_id"],
    ...(transaction ? { transaction } : {}),
  });
  return departments.map((department) => department.department_id);
};

/** Verify a department without relying on one particular role spelling. */
const assertDepartmentInScope = async (user, departmentId, transaction = null) => {
  const department = await Department.findOne({
    where: { department_id: departmentId },
    ...(transaction ? { transaction } : {}),
  });
  if (!department) throw scopeError("Department not found", 404);

  const collegeId = resolveCollegeScope(user);
  if (collegeId && department.college_id !== collegeId) {
    throw scopeError(`Access denied: department ${departmentId} is outside college ${collegeId}`);
  }
  return department;
};

/** A restricted registrar must be able to prove the student's college. */
const assertStudentInScope = async (user, student, transaction = null) => {
  const collegeId = resolveCollegeScope(user);
  if (!collegeId) return student;
  if (!student?.department_id) {
    throw scopeError("Access denied: student has no department in your college scope");
  }
  await assertDepartmentInScope(user, student.department_id, transaction);
  return student;
};

/** A registrar may not enroll students into (or mutate) another college's section. */
const assertSectionInScope = async (user, section, transaction = null) => {
  const collegeId = resolveCollegeScope(user);
  if (!collegeId) return section;

  const subject = section?.Subject || (section?.subject_id
    ? await Subject.findOne({ where: { subject_id: section.subject_id }, attributes: ["course_id"], ...(transaction ? { transaction } : {}) })
    : null);
  const course = subject?.course_id
    ? await Course.findOne({ where: { course_id: subject.course_id }, attributes: ["department_id"], ...(transaction ? { transaction } : {}) })
    : null;
  const department = course?.department_id
    ? await Department.findOne({ where: { department_id: course.department_id }, attributes: ["college_id"], ...(transaction ? { transaction } : {}) })
    : null;
  if (!department || department.college_id !== collegeId) {
    throw scopeError("Access denied: section is outside your college scope");
  }
  return section;
};

/** Resolve a course without guessing a university-wide default such as ECEG. */
const resolveCourseForDepartment = async (departmentId, requestedCourseId, transaction = null) => {
  const options = { ...(transaction ? { transaction } : {}) };
  if (requestedCourseId) {
    const course = await Course.findOne({
      where: { course_id: requestedCourseId, department_id: departmentId },
      attributes: ["course_id", "department_id"],
      ...options,
    });
    if (!course) throw scopeError("Course does not belong to the selected department", 400);
    return course;
  }

  const courses = await Course.findAll({
    where: { department_id: departmentId },
    attributes: ["course_id", "department_id"],
    ...options,
  });
  if (courses.length === 1) return courses[0];
  if (courses.length === 0) throw scopeError("No course is configured for this department", 400);
  throw scopeError("course_id is required when a department has multiple courses", 400);
};

export const getRegistrars = async (req, res) => {
  try {
    const scopeCollegeId = resolveCollegeScope(req.user, req.query.college_id);
    const where = {};
    if (scopeCollegeId) where.college_id = scopeCollegeId;

    const registrars = await Registrar.findAll({
      where,
      include: [
        { model: College, attributes: ["college_id", "college_code", "college_name"], required: false },
        { model: User, attributes: ["username", "status"], required: false },
      ],
      order: [["scope_type", "ASC"], ["full_name", "ASC"]],
    });
    return res.json({ success: true, data: registrars });
  } catch (error) {
    if (error.statusCode === 403) {
      return res.status(403).json({ success: false, message: error.message });
    }
    console.error("GetRegistrars Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const createRegistrar = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { registrar_id, username, password, scope_type, college_id, full_name, email, phone } = req.body;

    const registrarRole = await Role.findOne({ where: { role_name: "Registrar" }, transaction: t });
    if (!registrarRole) {
      await t.rollback();
      return res.status(400).json({ success: false, message: "Registrar role not configured in roles table" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = await User.create(
      { username, password: hashedPassword, role_id: registrarRole.role_id, status: "active" },
      { transaction: t }
    );

    const registrar = await Registrar.create(
      {
        registrar_id,
        user_id: newUser.user_id,
        scope_type,
        college_id: scope_type === "CENTRAL" ? null : college_id,
        full_name,
        email,
        phone: phone || null,
      },
      { transaction: t }
    );

    await t.commit();
    return res.status(201).json({ success: true, data: registrar });
  } catch (error) {
    await t.rollback();
    if (error.name === "SequelizeUniqueConstraintError") {
      return res.status(409).json({ success: false, message: "Registrar ID, username, or email already exists" });
    }
    if (error.name === "SequelizeValidationError") {
      return res.status(400).json({ success: false, message: error.errors?.[0]?.message || error.message });
    }
    console.error("CreateRegistrar Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const getRegistrarOverview = async (req, res) => {
  try {
    const scopeCollegeId = resolveCollegeScope(req.user, req.query.college_id);

    const deptWhere = {};
    if (scopeCollegeId) deptWhere.college_id = scopeCollegeId;

    const departments = await Department.findAll({
      where: deptWhere,
      include: [{ model: College, attributes: ["college_id", "college_code", "college_name"], required: false }],
      order: [["department_name", "ASC"]],
    });

    const deptIds = departments.map((d) => d.department_id);
    const collegeRecord = scopeCollegeId ? await College.findByPk(scopeCollegeId, { attributes: ["college_id", "college_name"] }) : null;

    const studentWhere = scopeCollegeId ? { department_id: deptIds.length ? deptIds : ["__NONE__"] } : {};
    const students = await Student.findAll({
      where: studentWhere,
      attributes: ["student_id", "name", "email", "department_id", "academic_status"],
      order: [["student_id", "ASC"]],
    });

    const studentIds = students.map((s) => s.student_id);

    let sectionCourseIds = null;
    if (scopeCollegeId) {
      const courses = await Course.findAll({
        where: { department_id: deptIds.length ? deptIds : ["__NONE__"] },
        attributes: ["course_id"],
      });
      sectionCourseIds = courses.map((course) => course.course_id);
    }
    const sectionSubjectInclude = {
      model: Subject,
      attributes: ["subject_id", "subject_name", "credit"],
      ...(scopeCollegeId
        ? {
            where: { course_id: sectionCourseIds.length ? sectionCourseIds : ["__NONE__"] },
            required: true,
          }
        : {}),
    };

    const sections = await CourseSection.findAll({
      include: [
        sectionSubjectInclude,
        { model: Semester, attributes: ["semester_id", "academic_year", "term", "is_active"] },
      ],
      order: [["section_id", "ASC"]],
    });

    const enrollmentWhere = scopeCollegeId ? { student_id: studentIds.length ? studentIds : ["__NONE__"] } : {};
    const activeEnrollmentsCount = await Enrollment.count({ where: { ...enrollmentWhere, status: "Enrolled" } });
    const activeSemester = await Semester.findOne({
      where: { is_active: true },
      attributes: ["semester_id", "academic_year", "term", "add_drop_deadline"],
    });

    const enrollments = await Enrollment.findAll({
      where: enrollmentWhere,
      include: [
        { model: Student, attributes: ["student_id", "name", "department_id"] },
        {
          model: CourseSection,
          include: [
            sectionSubjectInclude,
            { model: Semester, attributes: ["academic_year", "term"] },
          ],
        },
      ],
      order: [["enrolled_at", "DESC"]],
      limit: 50,
    });

    return res.json({
      success: true,
      scope: {
        role: req.user.role,
        scope_type: req.user.scope_type || "CENTRAL",
        college_id: scopeCollegeId,
        college_name: collegeRecord?.college_name || null,
      },
      summary: {
        departments_count: departments.length,
        students_count: students.length,
        sections_count: sections.length,
        active_enrollments_count: activeEnrollmentsCount,
        active_semester: activeSemester,
      },
      departments,
      students,
      sections,
      enrollments,
    });
  } catch (error) {
    if (error.statusCode === 403) {
      return res.status(403).json({ success: false, message: error.message });
    }
    console.error("GetRegistrarOverview Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const updateStudentAcademicStatus = async (req, res) => {
  try {
    const { student_id } = req.params;
    const { academic_status } = req.body;

    const student = await Student.findOne({ where: { student_id } });
    if (!student) {
      return res.status(404).json({ success: false, message: "Student not found" });
    }

    await assertStudentInScope(req.user, student);

    await student.update({ academic_status });
    return res.json({ success: true, message: "Academic standing updated", data: student });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    console.error("UpdateStudentAcademicStatus Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const getRegistrarAcademicRecords = async (req, res) => {
  try {
    const scopeCollegeId = resolveCollegeScope(req.user, req.query.college_id);
    const deptWhere = {};
    if (scopeCollegeId) deptWhere.college_id = scopeCollegeId;
    if (req.query.department_id) deptWhere.department_id = req.query.department_id;

    const departments = await Department.findAll({ where: deptWhere, attributes: ["department_id"] });
    const deptIds = departments.map((d) => d.department_id);

    // An empty department result must never turn into an unscoped query for a
    // restricted registrar (that would expose every student in the database).
    const studentWhere = scopeCollegeId || req.query.department_id
      ? { department_id: deptIds.length ? deptIds : ["__NONE__"] }
      : {};

    const students = await Student.findAll({
      where: studentWhere,
      attributes: ["student_id", "name", "department_id", "academic_status"],
      include: [
        {
          model: SemesterResult,
          attributes: ["semester", "academic_year", "sgpa", "cgpa", "result_status"],
          required: false,
        },
      ],
      order: [["student_id", "ASC"]],
      limit: 100,
    });

    const studentIds = students.map((s) => s.student_id);
    const attendanceRows = studentIds.length
      ? await Attendance.findAll({
          where: { student_id: studentIds },
          attributes: ["student_id", "status"],
        })
      : [];

    const attMap = {};
    for (const row of attendanceRows) {
      if (!attMap[row.student_id]) attMap[row.student_id] = { total: 0, attended: 0 };
      attMap[row.student_id].total += 1;
      if (row.status === "Present" || row.status === "Excused") {
        attMap[row.student_id].attended += 1;
      }
    }

    const records = students.map((s) => {
      const att = attMap[s.student_id] || { total: 0, attended: 0 };
      const attendancePct = att.total > 0 ? Math.round((att.attended / att.total) * 100) : null;
      const latestResult = s.SemesterResults?.[s.SemesterResults.length - 1] || null;
      return {
        student_id: s.student_id,
        name: s.name,
        department_id: s.department_id,
        academic_status: s.academic_status,
        attendance_pct: attendancePct,
        sessions_logged: att.total,
        latest_sgpa: latestResult?.sgpa ?? null,
        latest_cgpa: latestResult?.cgpa ?? null,
        result_status: latestResult?.result_status ?? null,
      };
    });

    return res.json({ success: true, data: records });
  } catch (error) {
    if (error.statusCode === 403) {
      return res.status(403).json({ success: false, message: error.message });
    }
    console.error("GetRegistrarAcademicRecords Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const updateRegistrarEnrollmentStatus = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { enrollment_id } = req.params;
    const { status } = req.body;

    const enrollment = await Enrollment.findByPk(enrollment_id, {
      include: [{ model: Student, attributes: ["student_id", "department_id"] }],
      transaction: t,
    });
    if (!enrollment) {
      await t.rollback();
      return res.status(404).json({ success: false, message: "Enrollment not found" });
    }

    try {
      await assertStudentInScope(req.user, enrollment.Student, t);
    } catch (error) {
      await t.rollback();
      return res.status(error.statusCode || 403).json({ success: false, message: error.message });
    }

    const section = await CourseSection.findByPk(enrollment.section_id, {
      lock: t.LOCK.UPDATE,
      transaction: t,
    });
    if (!section) {
      await t.rollback();
      return res.status(404).json({ success: false, message: "Section not found" });
    }
    await assertSectionInScope(req.user, section, t);

    const prevStatus = enrollment.status;
    if (prevStatus !== status && section) {
      if (status === "Enrolled" && prevStatus !== "Enrolled") {
        if (section.enrolled_count >= section.capacity) {
          await t.rollback();
          return res.status(409).json({ success: false, code: "SECTION_FULL", message: "Section has reached maximum capacity" });
        }
        await section.increment("enrolled_count", { by: 1, transaction: t });
      } else if (prevStatus === "Enrolled" && status === "Dropped" && section.enrolled_count > 0) {
        await section.decrement("enrolled_count", { by: 1, transaction: t });
      }
    }

    await enrollment.update({ status }, { transaction: t });
    await t.commit();
    return res.json({ success: true, message: `Enrollment updated to ${status}`, data: enrollment });
  } catch (error) {
    await t.rollback();
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    console.error("UpdateRegistrarEnrollmentStatus Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// ==========================================
// REGISTRAR CRUD: STUDENTS
// ==========================================
export const getRegistrarStudents = async (req, res) => {
  try {
    const scopeCollegeId = resolveCollegeScope(req.user, req.query.college_id);
    const deptWhere = {};
    if (scopeCollegeId) deptWhere.college_id = scopeCollegeId;
    if (req.query.department_id) deptWhere.department_id = req.query.department_id;

    const depts = await Department.findAll({ where: deptWhere, attributes: ["department_id"] });
    const deptIds = depts.map((d) => d.department_id);

    const where = {};
    if (scopeCollegeId || req.query.department_id) {
      where.department_id = deptIds.length ? deptIds : ["__NONE__"];
    }
    if (req.query.status) where.academic_status = req.query.status;
    if (req.query.search) {
      const q = `%${req.query.search.trim()}%`;
      where[Op.or] = [{ student_id: { [Op.like]: q } }, { name: { [Op.like]: q } }, { email: { [Op.like]: q } }];
    }

    const students = await Student.findAll({
      where,
      attributes: ["student_id", "name", "email", "gender", "dob", "department_id", "course_id", "year_of_study", "academic_status", "admission_year"],
      order: [["student_id", "ASC"]],
      limit: 100,
    });
    return res.json({ success: true, data: students });
  } catch (error) {
    if (error.statusCode === 403) return res.status(403).json({ success: false, message: error.message });
    console.error("GetRegistrarStudents Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const createRegistrarStudent = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const {
      student_id,
      name,
      email,
      dob = "2004-01-01",
      gender = "Other",
      department_id,
      course_id,
      admission_year = new Date().getFullYear(),
      year_of_study = "FY",
      academic_status = "Active",
    } = req.body;

    await assertDepartmentInScope(req.user, department_id, t);
    const course = await resolveCourseForDepartment(department_id, course_id, t);
    const studentRole = await Role.findOne({ where: { role_name: "Student" }, transaction: t });
    if (!studentRole) {
      await t.rollback();
      return res.status(400).json({ success: false, message: "Student role not found" });
    }

    const generatedPassword = !req.body.password;
    const temporaryPassword = generatedPassword ? crypto.randomBytes(12).toString("base64url") : req.body.password;
    if (temporaryPassword.length < 6) {
      await t.rollback();
      return res.status(400).json({ success: false, message: "Password must be at least 6 characters" });
    }
    const hashedPassword = await bcrypt.hash(temporaryPassword, 10);
    const newUser = await User.create(
      {
        username: student_id,
        password: hashedPassword,
        role_id: studentRole.role_id,
        status: "active",
      },
      { transaction: t }
    );

    const student = await Student.create(
      {
        student_id,
        user_id: newUser.user_id,
        name,
        email,
        dob,
        gender,
        department_id,
        course_id: course.course_id,
        admission_year,
        year_of_study,
        academic_status,
      },
      { transaction: t }
    );

    await t.commit();
    return res.status(201).json({
      success: true,
      message: "Student admitted successfully",
      data: student,
      ...(generatedPassword
        ? { login_info: { username: student_id, temporary_password: temporaryPassword } }
        : {}),
    });
  } catch (error) {
    await t.rollback();
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    if (error.name === "SequelizeUniqueConstraintError") {
      return res.status(409).json({ success: false, message: "Student ID or email already exists" });
    }
    console.error("CreateRegistrarStudent Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const updateRegistrarStudent = async (req, res) => {
  try {
    const { id } = req.params;
    const student = await Student.findOne({ where: { student_id: id } });
    if (!student) return res.status(404).json({ success: false, message: "Student not found" });

    await assertStudentInScope(req.user, student);
    const updates = {};
    if (req.body.department_id) {
      await assertDepartmentInScope(req.user, req.body.department_id);
      const course = await resolveCourseForDepartment(req.body.department_id, req.body.course_id);
      updates.course_id = course.course_id;
    } else if (req.body.course_id) {
      const course = await resolveCourseForDepartment(student.department_id, req.body.course_id);
      updates.course_id = course.course_id;
    }

    const allowed = ["name", "email", "gender", "department_id", "year_of_study", "academic_status"];
    for (const k of allowed) {
      if (req.body[k] !== undefined) updates[k] = req.body[k];
    }
    await student.update(updates);
    return res.json({ success: true, message: "Student profile updated", data: student });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    console.error("UpdateRegistrarStudent Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// ==========================================
// REGISTRAR CRUD: ENROLLMENTS & ROSTERS
// ==========================================
export const getRegistrarEnrollments = async (req, res) => {
  try {
    const scopeCollegeId = resolveCollegeScope(req.user, req.query.college_id);
    const studentFilter = {};
    let scopedStudentIds = null;
    if (scopeCollegeId) {
      const deptIds = await getDepartmentIdsForCollege(scopeCollegeId);
      const scopedStudents = await Student.findAll({
        where: { department_id: deptIds.length ? deptIds : ["__NONE__"] },
        attributes: ["student_id"],
      });
      scopedStudentIds = scopedStudents.map((student) => student.student_id);
      studentFilter.student_id = scopedStudentIds.length ? scopedStudentIds : ["__NONE__"];
    }
    if (req.query.student_id) {
      // Do not let a query parameter replace the restricted id set. Intersect
      // it instead, so another college's student id yields an empty result.
      studentFilter.student_id = scopeCollegeId
        ? scopedStudentIds.includes(req.query.student_id)
          ? req.query.student_id
          : ["__NONE__"]
        : req.query.student_id;
    }
    if (req.query.section_id) studentFilter.section_id = req.query.section_id;
    if (req.query.status) studentFilter.status = req.query.status;

    const enrollments = await Enrollment.findAll({
      where: studentFilter,
      include: [
        { model: Student, attributes: ["student_id", "name", "department_id"] },
        {
          model: CourseSection,
          include: [
            { model: Subject, attributes: ["subject_id", "subject_name", "credit"] },
            { model: Semester, attributes: ["academic_year", "term"] },
          ],
        },
      ],
      order: [["enrolled_at", "DESC"]],
      limit: 100,
    });
    return res.json({ success: true, data: enrollments });
  } catch (error) {
    if (error.statusCode === 403) return res.status(403).json({ success: false, message: error.message });
    console.error("GetRegistrarEnrollments Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const createRegistrarEnrollment = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { student_id, section_id } = req.body;
    const student = await Student.findOne({ where: { student_id }, transaction: t });
    if (!student) {
      await t.rollback();
      return res.status(404).json({ success: false, message: "Student not found" });
    }
    await assertStudentInScope(req.user, student, t);

    const section = await CourseSection.findByPk(section_id, {
      include: [{ model: Semester }, { model: Subject }],
      lock: t.LOCK.UPDATE,
      transaction: t,
    });
    if (!section) {
      await t.rollback();
      return res.status(404).json({ success: false, message: "Section not found" });
    }
    await assertSectionInScope(req.user, section, t);
    if (!section.Semester?.is_active) {
      await t.rollback();
      return res.status(422).json({ success: false, code: "TERM_INACTIVE", message: "Section semester is not active" });
    }
    if (section.enrolled_count >= section.capacity) {
      await t.rollback();
      return res.status(409).json({ success: false, code: "SECTION_FULL", message: "Section has reached maximum capacity" });
    }

    const prereqs = await SubjectPrerequisite.findAll({ where: { subject_id: section.subject_id }, transaction: t });
    if (prereqs.length > 0) {
      const prereqIds = prereqs.map((p) => p.prerequisite_subject_id);
      const completed = await Enrollment.findAll({
        where: { student_id, status: "Completed" },
        include: [{ model: CourseSection, where: { subject_id: prereqIds }, required: true }],
        transaction: t,
      });
      if (completed.length < prereqIds.length) {
        await t.rollback();
        return res.status(422).json({ success: false, code: "PREREQ_NOT_MET", message: "Missing required prerequisite courses" });
      }
    }

    const enrollment = await Enrollment.create({ student_id, section_id, status: "Enrolled" }, { transaction: t });
    await section.increment("enrolled_count", { by: 1, transaction: t });
    await t.commit();
    return res.status(201).json({ success: true, message: "Student enrolled successfully", data: enrollment });
  } catch (error) {
    await t.rollback();
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    if (error.name === "SequelizeUniqueConstraintError") {
      return res.status(409).json({ success: false, code: "DUPLICATE_ENROLLMENT", message: "Student is already enrolled in this section" });
    }
    console.error("CreateRegistrarEnrollment Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const dropRegistrarEnrollment = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { id } = req.params;
    const enrollment = await Enrollment.findByPk(id, {
      include: [{ model: Student, attributes: ["student_id", "department_id"] }],
      transaction: t,
    });
    if (!enrollment) {
      await t.rollback();
      return res.status(404).json({ success: false, message: "Enrollment not found" });
    }
    await assertStudentInScope(req.user, enrollment.Student, t);

    const section = await CourseSection.findByPk(enrollment.section_id, { lock: t.LOCK.UPDATE, transaction: t });
    if (!section) {
      await t.rollback();
      return res.status(404).json({ success: false, message: "Section not found" });
    }
    await assertSectionInScope(req.user, section, t);
    if (enrollment.status === "Enrolled" && section.enrolled_count > 0) {
      await section.decrement("enrolled_count", { by: 1, transaction: t });
    }
    await enrollment.update({ status: "Dropped" }, { transaction: t });
    await t.commit();
    return res.json({ success: true, message: "Enrollment dropped and seat restored" });
  } catch (error) {
    await t.rollback();
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    console.error("DropRegistrarEnrollment Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const getRegistrarSectionRoster = async (req, res) => {
  try {
    const { sectionId } = req.params;
    const section = await CourseSection.findByPk(sectionId, {
      include: [
        { model: Subject, attributes: ["subject_id", "subject_name", "credit", "course_id"] },
        { model: Semester, attributes: ["academic_year", "term"] },
      ],
    });
    if (!section) return res.status(404).json({ success: false, message: "Section not found" });

    await assertSectionInScope(req.user, section);
    const collegeId = resolveCollegeScope(req.user);
    const studentInclude = {
      model: Student,
      attributes: ["student_id", "name", "email", "department_id", "academic_status"],
    };

    if (collegeId) {
      // The section check above prevents cross-college sections. Also exclude
      // any orphaned enrollment whose student is outside the registrar's scope.
      const deptIds = await getDepartmentIdsForCollege(collegeId);
      studentInclude.where = { department_id: deptIds.length ? deptIds : ["__NONE__"] };
      studentInclude.required = true;
    }

    const enrollments = await Enrollment.findAll({
      where: { section_id: sectionId },
      include: [studentInclude],
      order: [["enrolled_at", "ASC"]],
    });

    return res.json({ success: true, section, roster: enrollments });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    console.error("GetRegistrarSectionRoster Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const getRegistrarStudentSummary = async (req, res) => {
  try {
    const { id } = req.params;
    const student = await Student.findOne({
      where: { student_id: id },
      attributes: ["student_id", "name", "email", "department_id", "course_id", "year_of_study", "academic_status"],
    });
    if (!student) return res.status(404).json({ success: false, message: "Student not found" });

    await assertStudentInScope(req.user, student);

    const [enrollments, semesterResults, attendanceRows] = await Promise.all([
      Enrollment.findAll({
        where: { student_id: id },
        include: [{ model: CourseSection, include: [{ model: Subject, attributes: ["subject_id", "subject_name", "credit"] }, { model: Semester, attributes: ["academic_year", "term"] }] }],
      }),
      SemesterResult.findAll({ where: { student_id: id }, order: [["semester", "ASC"]] }),
      Attendance.findAll({ where: { student_id: id }, attributes: ["status"] }),
    ]);

    const total = attendanceRows.length;
    const attended = attendanceRows.filter((a) => a.status === "Present" || a.status === "Excused").length;
    const attendance_pct = total > 0 ? Math.round((attended / total) * 100) : null;

    return res.json({
      success: true,
      student,
      attendance: { total_sessions: total, attended_sessions: attended, attendance_pct },
      enrollments,
      semesterResults,
    });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    console.error("GetRegistrarStudentSummary Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

const logRegistrarAudit = async (actorUserId, actorRole, action, targetEntity, targetId, details) => {
  try {
    await AuditLog.create({
      actor_user_id: actorUserId,
      actor_role: actorRole,
      action,
      target_entity: targetEntity,
      target_id: targetId,
      details: details ? JSON.stringify(details) : null,
    });
  } catch (err) {
    console.error("Registrar audit log write failed:", err);
  }
};

export const updateRegistrar = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { registrar_id } = req.params;
    const { full_name, email, phone, scope_type, college_id } = req.body;

    const registrar = await Registrar.findOne({ where: { registrar_id }, include: [{ model: User }], transaction: t });
    if (!registrar) {
      await t.rollback();
      return res.status(404).json({ success: false, message: "Registrar not found" });
    }

    // Enforce hierarchy rules
    if (scope_type === "CENTRAL" && college_id) {
      await t.rollback();
      return res.status(400).json({ success: false, message: "Central Registrar must not have a college_id" });
    }
    if (scope_type === "COLLEGE" && !college_id) {
      await t.rollback();
      return res.status(400).json({ success: false, message: "College Registrar must have exactly one college_id" });
    }

    const updateData = {};
    if (full_name !== undefined) updateData.full_name = full_name;
    if (email !== undefined) updateData.email = email;
    if (phone !== undefined) updateData.phone = phone || null;
    if (scope_type !== undefined) updateData.scope_type = scope_type;
    if (college_id !== undefined) updateData.college_id = scope_type === "CENTRAL" ? null : college_id;

    if (Object.keys(updateData).length > 0) {
      await registrar.update(updateData, { transaction: t });
    }

    // Update user email if provided
    if (email !== undefined && registrar.User) {
      await registrar.User.update({ email }, { transaction: t });
    }

    await t.commit();
    await logRegistrarAudit(
      req.user?.uid,
      req.user?.role,
      "UPDATE_REGISTRAR",
      "Registrar",
      registrar_id,
      { updated: updateData }
    );
    return res.json({ success: true, message: "Registrar updated successfully", data: registrar });
  } catch (error) {
    await t.rollback();
    if (error.name === "SequelizeUniqueConstraintError") {
      return res.status(409).json({ success: false, message: "Email already exists" });
    }
    console.error("UpdateRegistrar Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const toggleRegistrarStatus = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { registrar_id } = req.params;
    const { status } = req.body;

    if (!status || !["active", "inactive"].includes(status)) {
      await t.rollback();
      return res.status(400).json({ success: false, message: "status must be 'active' or 'inactive'" });
    }

    const registrar = await Registrar.findOne({ where: { registrar_id }, include: [{ model: User }], transaction: t });
    if (!registrar) {
      await t.rollback();
      return res.status(404).json({ success: false, message: "Registrar not found" });
    }

    // Prevent self-deactivation
    if (registrar.user_id === req.user?.uid && status === "inactive") {
      await t.rollback();
      return res.status(400).json({ success: false, message: "You cannot deactivate your own account" });
    }

    await registrar.User.update({ status }, { transaction: t });
    await t.commit();

    await logRegistrarAudit(
      req.user?.uid,
      req.user?.role,
      status === "inactive" ? "DEACTIVATE_REGISTRAR" : "ACTIVATE_REGISTRAR",
      "Registrar",
      registrar_id,
      { status }
    );
    return res.json({ success: true, message: `Registrar status set to ${status}`, data: { registrar_id, status } });
  } catch (error) {
    await t.rollback();
    console.error("ToggleRegistrarStatus Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const toggleStudentStatus = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { student_id } = req.params;
    const { status } = req.body;

    if (!status || !["active", "inactive"].includes(status)) {
      await t.rollback();
      return res.status(400).json({ success: false, message: "status must be 'active' or 'inactive'" });
    }

    const student = await Student.findOne({ where: { student_id }, include: [{ model: User }], transaction: t });
    if (!student) {
      await t.rollback();
      return res.status(404).json({ success: false, message: "Student not found" });
    }

    await assertStudentInScope(req.user, student, t);

    // Prevent self-deactivation
    if (student.user_id === req.user?.uid && status === "inactive") {
      await t.rollback();
      return res.status(400).json({ success: false, message: "You cannot deactivate your own account" });
    }

    await student.User.update({ status }, { transaction: t });
    await t.commit();

    await logRegistrarAudit(
      req.user?.uid,
      req.user?.role,
      status === "inactive" ? "DEACTIVATE_STUDENT" : "ACTIVATE_STUDENT",
      "Student",
      student_id,
      { status }
    );
    return res.json({ success: true, message: `Student status set to ${status}`, data: { student_id, status } });
  } catch (error) {
    await t.rollback();
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    console.error("ToggleStudentStatus Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};
