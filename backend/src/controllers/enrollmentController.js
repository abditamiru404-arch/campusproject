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
} from "../model/index.js";
import { resolveCollegeScope, isCollegeRegistrar, isCentralRegistrar } from "../middleware/scopeMiddleware.js";
import { checkCostSharingClearance } from "../services/costSharingService.js";

const MAX_SEMESTER_CREDITS = 21;

export const getMyEnrollments = async (req, res) => {
  try {
    const resolvedCollegeId = resolveCollegeScope(req.user);
    const student = await Student.findOne({ 
      where: { user_id: req.user.uid },
      ...(resolvedCollegeId && { college_id: resolvedCollegeId }),
      attributes: ["student_id"] });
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
    console.error("GetMyEnrollments Error:", error);
    return res.status(500).json({ success: false, code: "INTERNAL_ERROR", message: "Internal server error" });
  }
};

export const enrollInSection = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const resolvedCollegeId = resolveCollegeScope(req.user);
    const student =
      req.user.role === "Admin" && req.body.student_id
        ? await Student.findOne({ where: { student_id: req.body.student_id }, transaction: t, ...(resolvedCollegeId && { college_id: resolvedCollegeId }) })
        : await Student.findOne({ where: { user_id: req.user.uid }, transaction: t, ...(resolvedCollegeId && { college_id: resolvedCollegeId }) });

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
    if (req.user.role !== "Admin") {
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

    if (req.user.role !== "Admin") {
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
    console.error("DropEnrollment Error:", error);
    return res.status(500).json({ success: false, code: "INTERNAL_ERROR", message: "Internal server error" });
  }
};

export const getStudentTranscript = async (req, res) => {
  try {
    const student = await Student.findOne({
      where: { user_id: req.user.uid },
      attributes: ["student_id", "name", "email", "course_id", "academic_status", "admission_year"],
    });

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
    console.error("GetStudentTranscript Error:", error);
    return res.status(500).json({ success: false, code: "INTERNAL_ERROR", message: "Internal server error" });
  }
};
