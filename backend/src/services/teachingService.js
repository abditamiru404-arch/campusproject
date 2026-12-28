import { Op } from "sequelize";
import {
  sequelize,
  SectionAssessment,
  ExamMark,
  Attendance,
  Enrollment,
} from "../models/index.js";
import {
  LifecycleError,
  assertTermAllowsMutation,
  assertAssessmentWeightValid,
  assertScoreInBounds,
} from "../policies/lifecyclePolicy.js";

/**
 * Creates or updates a custom SectionAssessment inside a transaction,
 * enforcing active-term lock and section total weight <= 100%.
 */
export const createOrUpdateAssessment = async ({
  section,
  assessmentId = null,
  title,
  maxScore,
  weightPercentage,
  dueDate = null,
}) => {
  assertTermAllowsMutation(section.Phase1AcademicTerm || section.Semester, "GRADING");

  return sequelize.transaction(async (t) => {
    const existingAll = await SectionAssessment.findAll({
      where: {
        section_id: section.section_id,
        ...(assessmentId ? { assessment_id: { [Op.ne]: assessmentId } } : {}),
      },
      attributes: ["assessment_id", "weight_percentage"],
      transaction: t,
    });

    assertAssessmentWeightValid(
      existingAll.map((a) => a.weight_percentage),
      weightPercentage
    );

    if (assessmentId) {
      const target = await SectionAssessment.findOne({
        where: { assessment_id: assessmentId, section_id: section.section_id },
        transaction: t,
      });
      if (!target) {
        throw new LifecycleError("Assessment not found in this section", 404, "ASSESSMENT_NOT_FOUND");
      }
      await target.update(
        {
          ...(title !== undefined ? { title: title.trim() } : {}),
          ...(maxScore !== undefined ? { max_score: Number(maxScore) } : {}),
          ...(weightPercentage !== undefined ? { weight_percentage: Number(weightPercentage) } : {}),
          ...(dueDate !== undefined ? { due_date: dueDate } : {}),
        },
        { transaction: t }
      );
      return target;
    }

    return SectionAssessment.create(
      {
        section_id: section.section_id,
        title: title.trim(),
        max_score: Number(maxScore),
        weight_percentage: Number(weightPercentage),
        due_date: dueDate,
      },
      { transaction: t }
    );
  });
};

/**
 * Bulk-upserts ExamMarks for an assessment inside a transaction,
 * enforcing active-term lock, enrollment membership, and 0 <= score <= max_score.
 */
export const upsertAssessmentMarks = async ({ section, assessmentId, entries = [] }) => {
  assertTermAllowsMutation(section.Phase1AcademicTerm || section.Semester, "GRADING");

  if (!Array.isArray(entries) || entries.length === 0) {
    throw new LifecycleError("At least one mark entry is required", 400, "EMPTY_ENTRIES");
  }

  return sequelize.transaction(async (t) => {
    const assessment = await SectionAssessment.findOne({
      where: { assessment_id: assessmentId, section_id: section.section_id },
      transaction: t,
    });
    if (!assessment) {
      throw new LifecycleError("Assessment not found in this section", 404, "ASSESSMENT_NOT_FOUND");
    }

    const enrollments = await Enrollment.findAll({
      where: {
        section_id: section.section_id,
        enrollment_status: { [Op.in]: ["enrolled", "completed"] },
      },
      attributes: ["enrollment_id"],
      transaction: t,
    });
    const validEnrollments = new Set(enrollments.map((e) => e.enrollment_id));

    for (const item of entries) {
      if (!validEnrollments.has(Number(item.enrollment_id))) {
        throw new LifecycleError(
          `Enrollment ${item.enrollment_id} does not belong to this section`,
          400,
          "INVALID_ENROLLMENT"
        );
      }
      assertScoreInBounds(item.score, assessment.max_score);
    }

    const saved = [];
    for (const item of entries) {
      const existing = await ExamMark.findOne({
        where: { assessment_id: assessment.assessment_id, enrollment_id: item.enrollment_id },
        transaction: t,
      });
      if (existing) {
        await existing.update(
          { score: Number(item.score), remarks: item.remarks ?? null },
          { transaction: t }
        );
        saved.push(existing);
      } else {
        const created = await ExamMark.create(
          {
            assessment_id: assessment.assessment_id,
            enrollment_id: Number(item.enrollment_id),
            score: Number(item.score),
            remarks: item.remarks ?? null,
          },
          { transaction: t }
        );
        saved.push(created);
      }
    }

    return { assessment, savedCount: saved.length };
  });
};

/**
 * Bulk-upserts Attendance rows for a session_date inside a transaction,
 * enforcing UNIQUE (enrollment_id, session_date) and returning summary counts.
 */
export const saveSessionAttendance = async ({ section, sessionDate, entries = [] }) => {
  assertTermAllowsMutation(section.Phase1AcademicTerm || section.Semester, "ATTENDANCE");

  if (!Array.isArray(entries) || entries.length === 0) {
    throw new LifecycleError("At least one attendance entry is required", 400, "EMPTY_ENTRIES");
  }

  return sequelize.transaction(async (t) => {
    const enrollments = await Enrollment.findAll({
      where: {
        section_id: section.section_id,
        enrollment_status: { [Op.in]: ["enrolled", "completed"] },
      },
      attributes: ["enrollment_id"],
      transaction: t,
    });
    const validEnrollments = new Set(enrollments.map((e) => e.enrollment_id));

    const summary = { present: 0, absent: 0, excused: 0 };

    for (const item of entries) {
      if (!validEnrollments.has(Number(item.enrollment_id))) {
        throw new LifecycleError(
          `Enrollment ${item.enrollment_id} does not belong to this section`,
          400,
          "INVALID_ENROLLMENT"
        );
      }
      if (!["present", "absent", "excused"].includes(item.status)) {
        throw new LifecycleError(`Invalid attendance status: ${item.status}`, 400, "INVALID_STATUS");
      }
      summary[item.status] += 1;

      const existing = await Attendance.findOne({
        where: { enrollment_id: item.enrollment_id, session_date: sessionDate },
        transaction: t,
      });
      if (existing) {
        await existing.update(
          { status: item.status, remarks: item.remarks ?? null },
          { transaction: t }
        );
      } else {
        await Attendance.create(
          {
            enrollment_id: Number(item.enrollment_id),
            session_date: sessionDate,
            status: item.status,
            remarks: item.remarks ?? null,
          },
          { transaction: t }
        );
      }
    }

    return { sessionDate, total: entries.length, summary };
  });
};
