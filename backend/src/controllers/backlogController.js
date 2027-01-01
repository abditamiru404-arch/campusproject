import { sequelize } from "../config/db.js";
import { Op } from "sequelize";
import { Exam } from "../model/Exam.js";
import { SubjectComponent } from "../model/SubjectComponent.js";
import { Backlog } from "../model/Backlog.js";
import { BacklogAttempt } from "../model/BacklogAttempts.js";
import { StudentMarks } from "../model/StudentMarks.js";
import { Student } from "../model/Student.js";
import { Subject } from "../model/Subject.js";
import { SubjectResult } from "../model/SubjectResult.js";
import { SemesterResult } from "../model/SemesterResult.js";
import { evaluateRetakeGpaPolicy, toGpaAttempt } from "../policies/lifecyclePolicy.js";

// ==========================================
// 1. CREATE BACKLOG EXAM (with both internal & external components)
// ==========================================
export const createBacklogExam = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const {
      subject_id,
      semester,
      academic_year,
      internal_max,
      internal_min,
      external_max,
      external_min,
    } = req.body;

    // Validate subject
    const subject = await Subject.findOne({ where: { subject_id, semester } });
    if (!subject) {
      await t.rollback();
      return res.status(404).json({ success: false, message: "Subject not found for given semester" });
    }

    // Fetch original components to get default max/min if not provided
    const originalInternal = await SubjectComponent.findOne({
      where: { subject_id, type: "INTERNAL" }
    });
    const originalExternal = await SubjectComponent.findOne({
      where: { subject_id, type: "EXTERNAL" }
    });

    // Use provided values or fallback to original component's values, or default if not found
    const internalMax = internal_max ?? originalInternal?.max_marks ?? 25;
    const internalMin = internal_min ?? originalInternal?.min_marks ?? 11;
    const externalMax = external_max ?? originalExternal?.max_marks ?? 50;
    const externalMin = external_min ?? originalExternal?.min_marks ?? 22;

    // Create or find BACKLOG_INTERNAL component
    let internalComp = await SubjectComponent.findOne({
      where: { subject_id, type: "BACKLOG_INTERNAL" }
    });
    if (!internalComp) {
      internalComp = await SubjectComponent.create({
        subject_id,
        type: "BACKLOG_INTERNAL",
        max_marks: internalMax,
        min_marks: internalMin
      }, { transaction: t });
    }

    // Create or find BACKLOG_EXTERNAL component
    let externalComp = await SubjectComponent.findOne({
      where: { subject_id, type: "BACKLOG_EXTERNAL" }
    });
    if (!externalComp) {
      externalComp = await SubjectComponent.create({
        subject_id,
        type: "BACKLOG_EXTERNAL",
        max_marks: externalMax,
        min_marks: externalMin
      }, { transaction: t });
    }

    // Create the backlog exam
    const exam = await Exam.create({
      course_id: subject.course_id || req.user?.course_id || "BCA001",
      name: `Backlog - ${subject.subject_name} - ${Date.now()}`,
      exam_type: "BACKLOG",
      semester,
      academic_year,
      status: "DRAFT"
    }, { transaction: t });

    await t.commit();

    res.status(201).json({
      success: true,
      message: "Backlog exam created with both internal and external components",
      data: { exam, components: [internalComp, externalComp] }
    });

  } catch (err) {
    await t.rollback();
    res.status(500).json({ success: false, message: err.message });
  }
};

// ==========================================
// 2. GET ELIGIBLE STUDENTS
// ==========================================
export const getEligibleStudents = async (req, res) => {
  try {
    const { subject_id } = req.params;
    const backlogs = await Backlog.findAll({
      where: { subject_id, status: "ACTIVE" },
      include: [
        { model: Student, attributes: ["student_id", "name", "email"] },
        { model: Subject, attributes: ["subject_name"] }
      ]
    });
    res.json({ success: true, data: backlogs });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ==========================================
// 3. ENTER MARKS FOR A BACKLOG COMPONENT
// ==========================================
export const enterBacklogMarks = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { student_id, exam_id, subject_id, type, marks_obtained } = req.body;

    // Validate exam
    const exam = await Exam.findOne({ where: { exam_id, exam_type: "BACKLOG" } });
    if (!exam) {
      await t.rollback();
      return res.status(404).json({ success: false, message: "Backlog exam not found" });
    }

    // Validate backlog exists and is ACTIVE
    const backlog = await Backlog.findOne({
      where: { student_id, subject_id, status: "ACTIVE" }
    });
    if (!backlog) {
      await t.rollback();
      return res.status(404).json({ success: false, message: "Student does not have an active backlog for this subject" });
    }

    // Find the correct component (must be BACKLOG_INTERNAL or BACKLOG_EXTERNAL)
    const component = await SubjectComponent.findOne({
      where: { subject_id, type }
    });
    if (!component) throw new Error(`Component of type ${type} not found for this subject`);

    // Save/update marks
    const [marks, created] = await StudentMarks.upsert({
      student_id,
      subject_id,
      exam_id,
      component_id: component.component_id,
      marks_obtained
    }, { transaction: t, returning: true });

    await t.commit();

    res.json({
      success: true,
      message: created ? "Marks entered" : "Marks updated",
      data: marks
    });

  } catch (err) {
    await t.rollback();
    res.status(500).json({ success: false, message: err.message });
  }
};

// ==========================================
// 4. GENERATE BACKLOG RESULTS (both components)
// ==========================================
export const generateBacklogResult = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { exam_id } = req.body;

    const exam = await Exam.findOne({ where: { exam_id, exam_type: "BACKLOG" } });
    if (!exam) return res.status(404).json({ success: false, message: "Backlog exam not found" });
    if (exam.status !== "PUBLISHED") return res.status(400).json({ success: false, message: "Exam must be published first" });

    // Get all marks for this exam, including component info
    const marks = await StudentMarks.findAll({
      where: { exam_id },
      include: [{ model: SubjectComponent }]
    });

    // Group by student_id and subject_id
    const grouped = {};
    marks.forEach(m => {
      const key = `${m.student_id}-${m.subject_id}`;
      if (!grouped[key]) grouped[key] = { student_id: m.student_id, subject_id: m.subject_id, marks: [] };
      grouped[key].marks.push(m);
    });

    const results = [];

    for (const key in grouped) {
      const { student_id, subject_id, marks: studentMarks } = grouped[key];

      // Find internal and external backlog marks by component type (supports both BACKLOG_* and regular component types)
      const internalMark = studentMarks.find(m => m.SubjectComponent?.type === "BACKLOG_INTERNAL" || m.SubjectComponent?.type === "INTERNAL");
      const externalMark = studentMarks.find(m => m.SubjectComponent?.type === "BACKLOG_EXTERNAL" || m.SubjectComponent?.type === "EXTERNAL");

      // Allow result generation if at least external marks exist, or if at least one component mark exists
      const targetMark = externalMark || internalMark;
      if (!targetMark) {
        continue;
      }

      let internalObtained = 0;
      let internalMin = 0;
      if (internalMark) {
        internalObtained = Number(internalMark.marks_obtained || 0);
        internalMin = Number(internalMark.SubjectComponent?.min_marks || 0);
      } else {
        // Use existing regular semester internal marks if available
        const regularInternal = await StudentMarks.findOne({
          where: { student_id, subject_id },
          include: [{ model: SubjectComponent, where: { type: "INTERNAL" } }],
          transaction: t
        });
        if (regularInternal) {
          internalObtained = Number(regularInternal.marks_obtained || 0);
          internalMin = Number(regularInternal.SubjectComponent?.min_marks || 0);
        }
      }

      let externalObtained = 0;
      let externalMin = 0;
      if (externalMark) {
        externalObtained = Number(externalMark.marks_obtained || 0);
        externalMin = Number(externalMark.SubjectComponent?.min_marks || 0);
      }

      const internalPass = internalMark ? internalObtained >= internalMin : true;
      const externalPass = externalMark ? externalObtained >= externalMin : true;
      const totalObtained = internalObtained + externalObtained;
      const overallPass = internalPass && externalPass;

      // Find the backlog record
      const backlog = await Backlog.findOne({
        where: { student_id, subject_id, status: "ACTIVE" }
      });
      if (!backlog) continue;

      const nextAttempt = backlog.total_attempts + 1;

      if (overallPass) {
        await backlog.update({
          cleared_exam_id: exam_id,
          total_attempts: nextAttempt,
          status: "CLEARED"
        }, { transaction: t });

        // Calculate updated grade and grade points for the cleared backlog
        const maxInternal = internalMark ? Number(internalMark.SubjectComponent.max_marks || 40) : 40;
        const maxExternal = Number(externalMark?.SubjectComponent?.max_marks || 60);
        const totalMax = maxInternal + maxExternal;
        const percentage = totalMax > 0 ? parseFloat(((totalObtained / totalMax) * 100).toFixed(2)) : 0;
        
        let grade = "D";
        let gp = 5;
        if (percentage >= 90) { grade = "A+"; gp = 10; }
        else if (percentage >= 80) { grade = "A"; gp = 9; }
        else if (percentage >= 70) { grade = "B+"; gp = 8; }
        else if (percentage >= 60) { grade = "B"; gp = 7; }
        else if (percentage >= 50) { grade = "C"; gp = 6; }
        else if (percentage >= 40) { grade = "D"; gp = 5; }
        else { grade = "F"; gp = 0; }

        // Store the backlog attempt separately so the original failed attempt
        // remains available to the latest-attempt GPA policy.
        await SubjectResult.upsert(
          {
            student_id,
            subject_id,
            exam_id,
            is_pass: true,
            is_backlog: false,
            total_marks: totalObtained,
            percentage,
            grade,
            grade_point: gp
          },
          { transaction: t }
        );

        // Recalculate only after the last active backlog is cleared. Failed
        // subjects still count as attempted credits and can keep the term FAIL.
        const remainingBacklogs = await Backlog.count({
          where: { student_id, status: "ACTIVE" },
          transaction: t
        });

        if (remainingBacklogs === 0 && exam.semester) {
          const allSubResults = await SubjectResult.findAll({
            where: { student_id },
            include: [
              { model: Subject, attributes: ["credit", "semester"] },
              { model: Exam, attributes: ["exam_id", "semester"] },
            ],
            transaction: t
          });

          if (allSubResults.length > 0) {
            const semesterAttempts = allSubResults
              .filter((result) => Number(result.Exam?.semester ?? result.Subject?.semester) === Number(exam.semester))
              .map((result) => toGpaAttempt(result));
            const semesterSummary = evaluateRetakeGpaPolicy(semesterAttempts);
            const cumulativeSummary = evaluateRetakeGpaPolicy(allSubResults.map((result) => toGpaAttempt(result)));
            const passedAllCredits = semesterSummary.attemptedCredits > 0 &&
              semesterSummary.earnedCredits >= semesterSummary.attemptedCredits;

            await SemesterResult.update(
              {
                total_credits: semesterSummary.attemptedCredits,
                earned_credits: semesterSummary.earnedCredits,
                sgpa: semesterSummary.cumulativeGpa,
                cgpa: cumulativeSummary.cumulativeGpa,
                result_status: passedAllCredits ? "PASS" : "FAIL"
              },
              { where: { student_id, semester: exam.semester }, transaction: t }
            );
          }
        }
      } else {
        await backlog.update({
          total_attempts: nextAttempt
        }, { transaction: t });
      }

      // Record the attempt (overall result)
      await BacklogAttempt.create({
        backlog_id: backlog.backlog_id,
        exam_id,
        attempt_number: nextAttempt,
        result_status: overallPass ? "PASS" : "FAIL"
      }, { transaction: t });

      results.push({
        student_id,
        subject_id,
        internal_marks: internalObtained,
        internal_pass: internalPass,
        external_marks: externalObtained,
        external_pass: externalPass,
        overall_pass: overallPass,
        attempt: nextAttempt
      });
    }

    await t.commit();

    res.json({
      success: true,
      message: "Backlog results generated",
      data: results
    });

  } catch (err) {
    await t.rollback();
    res.status(500).json({ success: false, message: err.message });
  }
};

// ==========================================
// 5. GET ACTIVE BACKLOGS
// ==========================================
export const getActiveBacklogs = async (req, res) => {
  try {
    const backlogs = await Backlog.findAll({
      where: { status: "ACTIVE" },
      include: [
        { model: Student, attributes: ["student_id", "name", "email"] },
        { model: Subject, attributes: ["subject_name", "credit"] },
        { model: Exam, as: "FirstFailedExam", attributes: ["exam_id", "name"] }
      ]
    });
    res.json({ success: true, data: backlogs });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ==========================================
// 6. STUDENT BACKLOG HISTORY
// ==========================================
export const getStudentBacklogHistory = async (req, res) => {
  try {
    const { student_id } = req.params;
    const backlogs = await Backlog.findAll({
      where: { student_id },
      include: [
        { model: Subject, attributes: ["subject_name", "credit"] },
        { model: BacklogAttempt, include: [{ model: Exam, attributes: ["exam_id", "name"] }] }
      ]
    });
    res.json({ success: true, data: backlogs });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};