import { Op } from "sequelize";
import { sequelize } from "../config/db.js";
import {
  Attendance,
  CourseSection,
  Enrollment,
  Faculty,
  SectionAssessment,
  SectionAssessmentMark,
  Semester,
  Student,
  Subject,
} from "../model/index.js";

const toLetterGrade = (pct) => {
  if (pct >= 90) return "A+";
  if (pct >= 85) return "A";
  if (pct >= 80) return "A-";
  if (pct >= 75) return "B+";
  if (pct >= 70) return "B";
  if (pct >= 65) return "B-";
  if (pct >= 60) return "C+";
  if (pct >= 50) return "C";
  if (pct >= 40) return "D";
  return "F";
};

export const getTeacherHierarchy = async (req, res) => {
  try {
    const faculty = await Faculty.findOne({
      where: { user_id: req.user.uid },
      attributes: ["faculty_id", "name", "course_id", "email"],
    });

    if (!faculty) {
      return res.status(404).json({ success: false, message: "Faculty profile not found" });
    }

    const sections = await CourseSection.findAll({
      where: { faculty_id: faculty.faculty_id },
      include: [
        { model: Subject, attributes: ["subject_id", "subject_name", "credit", "course_id"] },
        { model: Semester, attributes: ["semester_id", "academic_year", "term", "is_active", "start_date", "end_date"] },
      ],
      order: [["semester_id", "DESC"], ["section_id", "ASC"]],
    });

    return res.json({
      success: true,
      faculty,
      sections,
    });
  } catch (error) {
    console.error("GetTeacherHierarchy Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const getSectionWorkspace = async (req, res) => {
  try {
    const section = req.section;
    const isEditable = Boolean(section.Semester?.is_active);

    const [enrollments, assessments, attendanceRows] = await Promise.all([
      Enrollment.findAll({
        where: { section_id: section.section_id, status: { [Op.in]: ["Enrolled", "Completed"] } },
        include: [{ model: Student, attributes: ["student_id", "name", "email", "department_id", "year_of_study"] }],
        order: [["enrolled_at", "ASC"]],
      }),
      SectionAssessment.findAll({
        where: { section_id: section.section_id },
        order: [["assessment_id", "ASC"]],
      }),
      Attendance.findAll({
        where: { class_id: `SEC_${section.section_id}` },
        attributes: ["id", "student_id", "date", "status", "lecture_no"],
        order: [["date", "DESC"]],
      }),
    ]);

    const assessmentIds = assessments.map((a) => a.assessment_id);
    const marks = assessmentIds.length
      ? await SectionAssessmentMark.findAll({
          where: { assessment_id: { [Op.in]: assessmentIds } },
        })
      : [];

    const marksMap = new Map();
    for (const m of marks) {
      marksMap.set(`${m.assessment_id}:${m.enrollment_id}`, m);
    }

    const gradeSummary = enrollments.map((enr) => {
      let weightedTotal = 0;
      let totalWeightEvaluated = 0;

      for (const a of assessments) {
        const mark = marksMap.get(`${a.assessment_id}:${enr.enrollment_id}`);
        if (mark !== undefined) {
          const pct = Number(a.max_score) > 0 ? (Number(mark.score) / Number(a.max_score)) * 100 : 0;
          weightedTotal += (pct * Number(a.weight_percentage)) / 100;
          totalWeightEvaluated += Number(a.weight_percentage);
        }
      }

      const stuAtt = attendanceRows.filter((a) => a.student_id === enr.student_id);
      const presentCount = stuAtt.filter((a) => a.status === "Present" || a.status === "Late").length;
      const attendancePct = stuAtt.length > 0 ? Math.round((presentCount / stuAtt.length) * 100) : 100;

      const roundedWeighted = Number(weightedTotal.toFixed(2));
      return {
        enrollment_id: enr.enrollment_id,
        student_id: enr.student_id,
        name: enr.Student?.name || enr.student_id,
        attendance_pct: attendancePct,
        weighted_score: roundedWeighted,
        evaluated_weight: Number(totalWeightEvaluated.toFixed(2)),
        letter_grade: totalWeightEvaluated > 0 ? toLetterGrade(roundedWeighted) : "—",
      };
    });

    return res.json({
      success: true,
      section,
      is_editable: isEditable,
      roster: enrollments,
      assessments,
      marks,
      attendance: attendanceRows,
      grade_summary: gradeSummary,
    });
  } catch (error) {
    console.error("GetSectionWorkspace Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const createSectionAssessment = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const section = req.section;
    const { title, max_score, weight_percentage } = req.body;

    const existing = await SectionAssessment.findAll({
      where: { section_id: section.section_id },
      transaction: t,
    });

    const currentWeight = existing.reduce((sum, a) => sum + Number(a.weight_percentage), 0);
    if (currentWeight + Number(weight_percentage) > 100.001) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        code: "WEIGHT_EXCEEDED",
        message: `Total assessment weight (${currentWeight}% + ${weight_percentage}%) cannot exceed 100%`,
      });
    }

    const created = await SectionAssessment.create(
      {
        section_id: section.section_id,
        title: title.trim(),
        max_score: Number(max_score),
        weight_percentage: Number(weight_percentage),
        created_by_faculty_id: req.faculty.faculty_id,
      },
      { transaction: t }
    );

    await t.commit();
    return res.status(201).json({ success: true, data: created });
  } catch (error) {
    await t.rollback();
    if (error.name === "SequelizeUniqueConstraintError") {
      return res.status(409).json({
        success: false,
        message: "An assessment with this title already exists in this section",
      });
    }
    console.error("CreateSectionAssessment Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const updateSectionAssessment = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { assessmentId } = req.params;
    const assessment = await SectionAssessment.findOne({
      where: { assessment_id: assessmentId, section_id: req.section.section_id },
      transaction: t,
    });

    if (!assessment) {
      await t.rollback();
      return res.status(404).json({ success: false, message: "Assessment not found in this section" });
    }

    const { title, max_score, weight_percentage } = req.body;

    if (weight_percentage !== undefined) {
      const others = await SectionAssessment.findAll({
        where: {
          section_id: req.section.section_id,
          assessment_id: { [Op.ne]: assessment.assessment_id },
        },
        transaction: t,
      });
      const otherWeight = others.reduce((sum, a) => sum + Number(a.weight_percentage), 0);
      if (otherWeight + Number(weight_percentage) > 100.001) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          code: "WEIGHT_EXCEEDED",
          message: `Total assessment weight (${otherWeight}% + ${weight_percentage}%) cannot exceed 100%`,
        });
      }
    }

    await assessment.update(
      {
        ...(title !== undefined ? { title: title.trim() } : {}),
        ...(max_score !== undefined ? { max_score: Number(max_score) } : {}),
        ...(weight_percentage !== undefined ? { weight_percentage: Number(weight_percentage) } : {}),
      },
      { transaction: t }
    );

    await t.commit();
    return res.json({ success: true, data: assessment });
  } catch (error) {
    await t.rollback();
    console.error("UpdateSectionAssessment Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const deleteSectionAssessment = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { assessmentId } = req.params;
    const assessment = await SectionAssessment.findOne({
      where: { assessment_id: assessmentId, section_id: req.section.section_id },
      transaction: t,
    });
    if (!assessment) {
      await t.rollback();
      return res.status(404).json({ success: false, message: "Assessment not found" });
    }

    await SectionAssessmentMark.destroy({ where: { assessment_id: assessment.assessment_id }, transaction: t });
    await assessment.destroy({ transaction: t });
    await t.commit();
    return res.json({ success: true, message: "Assessment deleted" });
  } catch (error) {
    await t.rollback();
    console.error("DeleteSectionAssessment Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const saveSectionAssessmentMarks = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { assessment_id, entries } = req.body;
    const assessment = await SectionAssessment.findOne({
      where: { assessment_id, section_id: req.section.section_id },
      transaction: t,
    });

    if (!assessment) {
      await t.rollback();
      return res.status(404).json({ success: false, message: "Assessment not found in this section" });
    }

    const enrollments = await Enrollment.findAll({
      where: { section_id: req.section.section_id, status: { [Op.in]: ["Enrolled", "Completed"] } },
      attributes: ["enrollment_id"],
      transaction: t,
    });
    const validEnrollments = new Set(enrollments.map((e) => e.enrollment_id));
    const maxScore = Number(assessment.max_score);

    for (const item of entries) {
      if (!validEnrollments.has(Number(item.enrollment_id))) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message: `Enrollment ${item.enrollment_id} does not belong to this section`,
        });
      }
      const score = Number(item.score);
      if (Number.isNaN(score) || score < 0 || score > maxScore) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message: `Score (${item.score}) must be between 0 and ${maxScore}`,
        });
      }
    }

    for (const item of entries) {
      const existing = await SectionAssessmentMark.findOne({
        where: { assessment_id: assessment.assessment_id, enrollment_id: item.enrollment_id },
        transaction: t,
      });
      if (existing) {
        await existing.update(
          { score: Number(item.score), remarks: item.remarks || null },
          { transaction: t }
        );
      } else {
        await SectionAssessmentMark.create(
          {
            assessment_id: assessment.assessment_id,
            enrollment_id: Number(item.enrollment_id),
            score: Number(item.score),
            remarks: item.remarks || null,
          },
          { transaction: t }
        );
      }
    }

    await t.commit();
    return res.json({
      success: true,
      message: `Saved ${entries.length} marks for ${assessment.title}`,
    });
  } catch (error) {
    await t.rollback();
    console.error("SaveSectionAssessmentMarks Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const saveSectionAttendance = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const section = req.section;
    const { session_date, entries } = req.body;
    const classId = `SEC_${section.section_id}`;

    const roster = await Enrollment.findAll({
      where: { section_id: section.section_id, status: { [Op.in]: ["Enrolled", "Completed"] } },
      attributes: ["student_id"],
      transaction: t,
    });
    const validStudentIds = new Set(roster.map((enrollment) => String(enrollment.student_id)));
    const seenStudentIds = new Set();
    for (const item of entries) {
      const studentId = String(item.student_id);
      if (!validStudentIds.has(studentId)) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message: `Student ${item.student_id} does not belong to this section`,
        });
      }
      if (seenStudentIds.has(studentId)) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message: `Student ${item.student_id} appears more than once in the attendance payload`,
        });
      }
      seenStudentIds.add(studentId);
    }

    for (const item of entries) {
      const existing = await Attendance.findOne({
        where: {
          student_id: item.student_id,
          subject_id: section.subject_id,
          class_id: classId,
          date: session_date,
          lecture_no: 1,
        },
        transaction: t,
      });

      if (existing) {
        await existing.update({ status: item.status }, { transaction: t });
      } else {
        await Attendance.create(
          {
            student_id: item.student_id,
            subject_id: section.subject_id,
            faculty_id: section.faculty_id,
            class_id: classId,
            lecture_no: 1,
            date: session_date,
            status: item.status,
          },
          { transaction: t }
        );
      }
    }

    await t.commit();
    return res.json({
      success: true,
      message: `Saved attendance for ${entries.length} students on ${session_date}`,
    });
  } catch (error) {
    await t.rollback();
    console.error("SaveSectionAttendance Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};
