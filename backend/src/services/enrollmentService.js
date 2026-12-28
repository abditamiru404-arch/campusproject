import { sequelize } from "../config/db.js";
import {
  Student,
  ClassSection,
  AcademicTerm,
  Course,
  Enrollment,
} from "../models/index.js";
import {
  LifecycleError,
  ENROLLMENT_STATUS_TRANSITIONS,
  assertStudentEligibleToEnroll,
  assertTermAllowsMutation,
} from "../policies/lifecyclePolicy.js";

/**
 * Atomically enrolls an eligible student in an active-term CourseSection.
 * Uses row-level locking (t.LOCK.UPDATE) on CourseSection to prevent concurrent over-enrollment.
 */
export const enrollStudentInSection = async ({
  studentId,
  sectionId,
  isRegistrarOverride = false,
}) => {
  return sequelize.transaction(async (t) => {
    const student = await Student.findByPk(studentId, { transaction: t });
    if (!student) {
      throw new LifecycleError("Student not found", 404, "STUDENT_NOT_FOUND");
    }

    const section = await ClassSection.findByPk(sectionId, {
      include: [
        { model: AcademicTerm },
        { model: Course },
      ],
      lock: t.LOCK.UPDATE,
      transaction: t,
    });
    if (!section) {
      throw new LifecycleError("Class section not found", 404, "SECTION_NOT_FOUND");
    }

    const term = section.Phase1AcademicTerm;
    const course = section.Phase1Course;

    assertStudentEligibleToEnroll(student, term, isRegistrarOverride);

    // 1. Check duplicate (student_id, section_id)
    const duplicate = await Enrollment.findOne({
      where: { student_id: student.student_id, section_id: section.section_id },
      transaction: t,
    });
    if (duplicate) {
      throw new LifecycleError(
        "Student is already registered in this class section",
        409,
        "DUPLICATE_ENROLLMENT"
      );
    }

    // 2. Check prerequisite completion if course.prerequisite_course_id is set
    if (course?.prerequisite_course_id && !isRegistrarOverride) {
      const completedPrereq = await Enrollment.findOne({
        where: {
          student_id: student.student_id,
          enrollment_status: "completed",
        },
        include: [
          {
            model: ClassSection,
            required: true,
            where: { course_id: course.prerequisite_course_id },
          },
        ],
        transaction: t,
      });
      if (!completedPrereq) {
        throw new LifecycleError(
          `Prerequisite course (${course.prerequisite_course_id}) must be completed before enrolling`,
          422,
          "PREREQUISITE_MISSING"
        );
      }
    }

    // 3. Check seat capacity
    if (Number(section.enrolled_count) >= Number(section.capacity)) {
      throw new LifecycleError("Class section has reached full capacity", 409, "SECTION_FULL");
    }

    // 4. Create enrollment & atomically increment enrolled_count
    const enrollment = await Enrollment.create(
      {
        student_id: student.student_id,
        section_id: section.section_id,
        enrollment_status: "enrolled",
      },
      { transaction: t }
    );

    await section.increment("enrolled_count", { by: 1, transaction: t });
    await section.reload({ transaction: t });

    return { enrollment, section };
  });
};

/**
 * Atomically updates enrollment status or drops an enrollment, decrementing enrolled_count safely.
 */
export const updateOrDropEnrollment = async ({
  enrollmentId,
  nextStatus = "dropped",
  letterGrade = undefined,
  gradePoints = undefined,
  isRegistrarOverride = false,
}) => {
  return sequelize.transaction(async (t) => {
    const enrollment = await Enrollment.findByPk(enrollmentId, { transaction: t });
    if (!enrollment) {
      throw new LifecycleError("Enrollment not found", 404, "ENROLLMENT_NOT_FOUND");
    }

    const section = await ClassSection.findByPk(enrollment.section_id, {
      include: [{ model: AcademicTerm }],
      lock: t.LOCK.UPDATE,
      transaction: t,
    });
    if (!section) {
      throw new LifecycleError("Parent class section not found", 404, "SECTION_NOT_FOUND");
    }

    assertTermAllowsMutation(
      section.Phase1AcademicTerm,
      nextStatus === "dropped" && !isRegistrarOverride ? "ENROLLMENT" : "GRADING"
    );

    const allowedNext = ENROLLMENT_STATUS_TRANSITIONS[enrollment.enrollment_status] || [];
    if (nextStatus !== enrollment.enrollment_status && !allowedNext.includes(nextStatus)) {
      throw new LifecycleError(
        `Invalid enrollment transition from '${enrollment.enrollment_status}' to '${nextStatus}'`,
        409,
        "INVALID_ENROLLMENT_TRANSITION"
      );
    }

    const wasCounted = ["pending", "enrolled"].includes(enrollment.enrollment_status);
    const willBeDropped = nextStatus === "dropped";

    await enrollment.update(
      {
        enrollment_status: nextStatus,
        ...(letterGrade !== undefined ? { letter_grade: letterGrade } : {}),
        ...(gradePoints !== undefined ? { grade_points: gradePoints } : {}),
      },
      { transaction: t }
    );

    if (wasCounted && willBeDropped && Number(section.enrolled_count) > 0) {
      await section.decrement("enrolled_count", { by: 1, transaction: t });
      await section.reload({ transaction: t });
    }

    return { enrollment, section };
  });
};
