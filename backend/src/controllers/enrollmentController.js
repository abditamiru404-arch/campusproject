import { sequelize } from "../config/db.js";
import {
  Enrollment,
  CourseSection,
  Semester,
  Subject,
  Student,
  Faculty,
  SubjectPrerequisite,
  SemesterResult,
  Department,
  Course,
} from "../model/index.js";
import { isAdminUser, resolveCollegeScope } from "../middleware/scopeMiddleware.js";
import { checkCostSharingClearance } from "../services/costSharingService.js";

const MAX_SEMESTER_CREDITS = 21;

const transactionOptions = (transaction) => (transaction ? { transaction } : {});

/** Students store a department directly, or reach it through their course. */
const findStudentDepartment = async (student, transaction = null) => {
  const options = transactionOptions(transaction);
  if (student?.department_id) {
    return Department.findOne({
      where: { department_id: student.department_id },
      attributes: ["department_id", "college_id"],
      ...options,
    });
  }
  if (!student?.course_id) return null;
  const course = await Course.findOne({
    where: { course_id: student.course_id },
    attributes: ["department_id"],
    ...options,
  });
  if (!course?.department_id) return null;
  return Department.findOne({
    where: { department_id: course.department_id },
    attributes: ["department_id", "college_id"],
    ...options,
  });
};

/** Never put a non-existent students.college_id column in a query. */
const assertStudentCollegeScope = async (user, student, transaction = null) => {
  const collegeId = resolveCollegeScope(user);
  if (!collegeId) return student;
  const department = await findStudentDepartment(student, transaction);
  if (!department || department.college_id !== collegeId) {
    const error = new Error("Access denied: student is outside your college scope");
    error.statusCode = 403;
    error.code = "FORBIDDEN_COLLEGE_SCOPE";
    throw error;
  }
  return student;
};

const assertSectionCollegeScope = async (user, section, transaction = null) => {
  const collegeId = resolveCollegeScope(user);
  if (!collegeId) return section;
  const options = transactionOptions(transaction);
  const subject = section.Subject || await Subject.findOne({
    where: { subject_id: section.subject_id },
    attributes: ["course_id"],
    ...options,
  });
  const course = subject?.course_id
    ? await Course.findOne({ where: { course_id: subject.course_id }, attributes: ["department_id"], ...options })
    : null;
  const department = course?.department_id
    ? await Department.findOne({ where: { department_id: course.department_id }, attributes: ["college_id"], ...options })
    : null;
  if (!department || department.college_id !== collegeId) {
    const error = new Error("Access denied: section is outside your college scope");
    error.statusCode = 403;
    error.code = "FORBIDDEN_COLLEGE_SCOPE";
    throw error;
  }
  return section;
};

const findRequestStudent = async (req, transaction = null) => {
  const isAdmin = isAdminUser(req.user);
  const requestedStudentId = isAdmin && (req.body?.student_id || req.query?.student_id);
  const student = await Student.findOne({
    where: requestedStudentId
      ? { student_id: requestedStudentId }
      : { user_id: req.user.uid },
    ...transactionOptions(transaction),
  });
  if (student) await assertStudentCollegeScope(req.user, student, transaction);
  return student;
};

export const getMyEnrollments = async (req, res) => {
  try {
    const student = await findRequestStudent(req);
    if (!student) {
      return res.status(404).json({ success: false, code: "STUDENT_NOT_FOUND", message: "Student profile not found" });
    }

    const enrollments = await Enrollment.findAll({
      where: { student_id: student.student_id },
      include: [
        {
          model: CourseSection,
          include: [
            { model: Subject, attributes: ["subject_id", "subject_name", "credit"] },
            { model: Semester, attributes: ["semester_id", "academic_year", "term", "is_active", "add_drop_deadline"] },
            { model: Faculty, attributes: ["faculty_id", "name"] },
          ],
        },
      ],
      order: [["enrolled_at", "DESC"]],
    });

    return res.json({ success: true, data: enrollments });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, code: error.code || "ACCESS_DENIED", message: error.message });
    }
    console.error("GetMyEnrollments Error:", error);
    return res.status(500).json({ success: false, code: "INTERNAL_ERROR", message: "Internal server error" });
  }
};

export const enrollInSection = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { section_id } = req.body;
    const student = await findRequestStudent(req, t);

    if (!student) {
      await t.rollback();
      return res.status(404).json({ success: false, code: "STUDENT_NOT_FOUND", message: "Student profile not found" });
    }

    // Lock section row to prevent concurrent over-enrollment
    const section = await CourseSection.findByPk(section_id, {
      include: [{ model: Semester }, { model: Subject }],
      lock: t.LOCK.UPDATE,
      transaction: t,
    });
    if (!section) {
      await t.rollback();
      return res.status(404).json({ success: false, code: "SECTION_NOT_FOUND", message: "Section not found" });
    }
    await assertSectionCollegeScope(req.user, section, t);

    // Cost-sharing clearance gate for the target academic year and semester
    const clearance = await checkCostSharingClearance(
      student.student_id,
      section.Semester?.academic_year,
      section.Semester?.term,
      { transaction: t }
    );
    if (!clearance.eligible) {
      await t.rollback();
      return res.status(403).json({
        success: false,
        code: clearance.code,
        message: clearance.message,
        academic_year: clearance.academic_year,
        semester: clearance.semester,
      });
    }

    const today = new Date().toISOString().slice(0, 10);
    if (!isAdminUser(req.user)) {
      if (!section.Semester?.is_active || today > section.Semester.add_drop_deadline) {
        await t.rollback();
        return res.status(422).json({
          success: false,
          code: "DEADLINE_PASSED",
          message: "Registration window is closed for this semester",
        });
      }
    }

    if (section.enrolled_count >= section.capacity) {
      await t.rollback();
      return res.status(409).json({
        success: false,
        code: "SECTION_FULL",
        message: "Section has reached maximum capacity",
      });
    }

    // Check prerequisites
    const prereqs = await SubjectPrerequisite.findAll({
      where: { subject_id: section.subject_id },
      transaction: t,
    });
    if (prereqs.length > 0) {
      const prereqIds = prereqs.map((p) => p.prerequisite_subject_id);
      const completed = await Enrollment.findAll({
        where: { student_id: student.student_id, status: "Completed" },
        include: [{ model: CourseSection, where: { subject_id: prereqIds }, required: true }],
        transaction: t,
      });
      if (completed.length < prereqIds.length) {
        await t.rollback();
        return res.status(422).json({
          success: false,
          code: "PREREQ_NOT_MET",
          message: "Missing required prerequisite courses",
        });
      }
    }

    // Check course prerequisite if course.prerequisite_course_id is set
    const coursePrereq = section.Course?.prerequisite_course_id;
    if (coursePrereq) {
      const completedCoursePrereq = await Enrollment.findOne({
        where: {
          student_id: student.student_id,
          status: "Completed",
          include: [{ model: CourseSection, where: { course_id: coursePrereq } }],
        },
        transaction: t,
      });
      if (!completedCoursePrereq) {
        await t.rollback();
        return res.status(422).json({
          success: false,
          code: "PREREQ_NOT_MET",
          message: `Prerequisite course (${coursePrereq}) must be completed before enrolling`,
        });
      }
    }

    // Check semester credit limit
    const activeEnrollments = await Enrollment.findAll({
      where: { student_id: student.student_id, status: "Enrolled" },
      include: [
        {
          model: CourseSection,
          where: { semester_id: section.semester_id },
          required: true,
          include: [{ model: Subject, attributes: ["credit"] }],
        },
      ],
      transaction: t,
    });
    const currentCredits = activeEnrollments.reduce(
      (sum, e) => sum + (e.CourseSection?.Subject?.credit || 0),
      0
    );
    const subjectCredit = section.Subject?.credit || 0;
    if (currentCredits + subjectCredit > MAX_SEMESTER_CREDITS) {
      await t.rollback();
      return res.status(422).json({
        success: false,
        code: "CREDIT_LIMIT_EXCEEDED",
        message: `Exceeds ${MAX_SEMESTER_CREDITS} credit-hour limit per semester`,
      });
    }

    const enrollment = await Enrollment.create(
      { student_id: student.student_id, section_id, status: "Enrolled" },
      { transaction: t }
    );
    await section.increment("enrolled_count", { by: 1, transaction: t });

    await t.commit();
    return res.status(201).json({ success: true, data: enrollment });
  } catch (error) {
    await t.rollback();
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, code: error.code || "ACCESS_DENIED", message: error.message });
    }
    if (error.name === "SequelizeUniqueConstraintError") {
      return res.status(409).json({
        success: false,
        code: "DUPLICATE_ENROLLMENT",
        message: "Student is already enrolled in this section",
      });
    }
    console.error("EnrollInSection Error:", error);
    return res.status(500).json({ success: false, code: "INTERNAL_ERROR", message: "Internal server error" });
  }
};

export const dropEnrollment = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { id } = req.params;
    const enrollment = await Enrollment.findByPk(id, {
      include: [{ model: CourseSection, include: [{ model: Semester }] }],
      transaction: t,
    });

    if (!enrollment) {
      await t.rollback();
      return res.status(404).json({ success: false, code: "ENROLLMENT_NOT_FOUND", message: "Enrollment not found" });
    }

    if (!isAdminUser(req.user)) {
      const student = await Student.findOne({ where: { user_id: req.user.uid }, transaction: t });
      if (!student || student.student_id !== enrollment.student_id) {
        await t.rollback();
        return res.status(403).json({ success: false, code: "ACCESS_DENIED", message: "Access denied" });
      }
      const today = new Date().toISOString().slice(0, 10);
      if (today > enrollment.CourseSection?.Semester?.add_drop_deadline) {
        await t.rollback();
        return res.status(422).json({
          success: false,
          code: "DEADLINE_PASSED",
          message: "Add/Drop deadline has passed",
        });
      }
    }

    if (enrollment.status !== "Enrolled") {
      await t.rollback();
      return res.status(400).json({ success: false, code: "ENROLLMENT_NOT_ENROLLED", message: "Only active enrollments can be dropped" });
    }

    await enrollment.update({ status: "Dropped" }, { transaction: t });
    if (enrollment.CourseSection.enrolled_count > 0) {
      await enrollment.CourseSection.decrement("enrolled_count", { by: 1, transaction: t });
    }

    await t.commit();
    return res.json({ success: true, message: "Course dropped successfully" });
  } catch (error) {
    await t.rollback();
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, code: error.code || "ACCESS_DENIED", message: error.message });
    }
    console.error("DropEnrollment Error:", error);
    return res.status(500).json({ success: false, code: "INTERNAL_ERROR", message: "Internal server error" });
  }
};

export const getStudentTranscript = async (req, res) => {
  try {
    const student = await findRequestStudent(req);

    if (!student) {
      return res.status(404).json({ success: false, code: "STUDENT_NOT_FOUND", message: "Student profile not found" });
    }

    const [enrollments, semesterResults] = await Promise.all([
      Enrollment.findAll({
        where: { student_id: student.student_id, status: ["Enrolled", "Completed", "Failed"] },
        include: [
          {
            model: CourseSection,
            include: [
              { model: Subject, attributes: ["subject_id", "subject_name", "credit"] },
              { model: Semester, attributes: ["semester_id", "academic_year", "term"] },
              { model: Faculty, attributes: ["faculty_id", "name"] },
            ],
          },
        ],
        order: [["enrolled_at", "ASC"]],
      }),
      SemesterResult.findAll({
        where: { student_id: student.student_id },
        order: [["semester", "ASC"]],
      }),
    ]);

    return res.json({
      success: true,
      student,
      enrollments,
      semesterResults,
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, code: error.code || "ACCESS_DENIED", message: error.message });
    }
    console.error("GetStudentTranscript Error:", error);
    return res.status(500).json({ success: false, code: "INTERNAL_ERROR", message: "Internal server error" });
  }
};
