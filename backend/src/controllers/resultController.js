import { sequelize } from "../config/db.js";
import { Op } from "sequelize";
import { Student } from "../model/Student.js";
import { Department } from "../model/Department.js";
import { Course } from "../model/Course.js";
import { Subject } from "../model/Subject.js";
import { SubjectComponent } from "../model/SubjectComponent.js";
import { StudentMarks } from "../model/StudentMarks.js";
import { SubjectResult } from "../model/SubjectResult.js";
import { SemesterResult } from "../model/SemesterResult.js";
import { Exam } from "../model/Exam.js";
import { Backlog } from "../model/Backlog.js";
import { BacklogAttempt } from "../model/BacklogAttempts.js";
import { Class } from "../model/Class.js";
import { isAdminUser, isRegistrarUser, isStudentUser, resolveCollegeScope } from "../middleware/scopeMiddleware.js";
import { calculateWeightedGpa, evaluateRetakeGpaPolicy, toGpaAttempt } from "../policies/lifecyclePolicy.js";

export { calculateWeightedGpa };

// ======================
// GRADE FUNCTION
// ======================
const getGrade = (percentage) => {
  if (percentage >= 90) return { grade: "A+", gp: 10 };
  if (percentage >= 80) return { grade: "A", gp: 9 };
  if (percentage >= 70) return { grade: "B+", gp: 8 };
  if (percentage >= 60) return { grade: "B", gp: 7 };
  if (percentage >= 50) return { grade: "C", gp: 6 };
  if (percentage >= 40) return { grade: "D", gp: 5 };
  return { grade: "F", gp: 0 };
};

// ======================
// CORE RESULT GENERATION
// ======================
const generateResultForStudent = async (
  student_id,
  exam_id,
  transaction,
  options = { skipExisting: false }
) => {
  // ---------- Student + Class ----------
  const student = await Student.findOne({
    where: { student_id },
    include: [{ model: Class, attributes: ["semester", "academic_year"] }],
    transaction
  });
  if (!student) throw new Error("Student not found");
  const semester = student.Class?.semester;
  if (!semester) throw new Error("Student semester not found");

  const academic_year = student.Class?.academic_year;
  if (!academic_year) throw new Error("Student academic year not found");

  // ---------- Exam ----------
  const exam = await Exam.findByPk(exam_id, { transaction });
  if (!exam) throw new Error("Exam not found");
  if (exam.status !== "PUBLISHED") throw new Error("Exam is not published");

  // ---------- Prevent duplicate ----------
  const existing = await SemesterResult.findOne({
    where: { student_id, exam_id },
    transaction
  });
  if (existing) {
    if (options.skipExisting) return null;
    throw new Error("Result already generated");
  }

  // ---------- Subjects for this semester & course ----------
  const subjects = await Subject.findAll({
    where: {
      semester,
      course_id: student.course_id
    },
    transaction
  });
  if (!subjects.length) throw new Error("No subjects found");
  const subjectIds = subjects.map(s => s.subject_id);

  // ---------- Fetch all components ----------
  const components = await SubjectComponent.findAll({
    where: { subject_id: subjectIds },
    transaction
  });
  const componentMap = {};
  components.forEach(c => {
    if (!componentMap[c.subject_id]) componentMap[c.subject_id] = [];
    componentMap[c.subject_id].push(c);
  });

  // ---------- Identify internal exams ----------
  const otherRegularExams = await Exam.findAll({
    where: {
      semester,
      course_id: student.course_id,
      exam_type: "REGULAR",
      exam_id: { [Op.ne]: exam_id },
      status: "PUBLISHED"
    },
    attributes: ["exam_id"],
    transaction
  });
  const internalExamIds = otherRegularExams.map(e => e.exam_id);

  // ---------- Fetch all relevant marks ----------
  const allMarks = await StudentMarks.findAll({
    where: {
      student_id,
      subject_id: { [Op.in]: subjectIds },
      [Op.or]: [
        { exam_id },
        { exam_id: { [Op.in]: internalExamIds } },
        { exam_id: null }
      ]
    },
    transaction
  });

  // ---------- Build marks map ----------
  const marksMap = {};
  allMarks.forEach(m => {
    const key = `${m.subject_id}_${m.component_id}`;
    if (!marksMap[key]) marksMap[key] = [];
    marksMap[key].push(m);
  });

  let totalCreditsAll = 0;               // sum of credits of all subjects
  let totalPassedCredits = 0;            // sum of credits of passed subjects only
  let totalWeightedGradePoints = 0;       // Σ(credits × grade point)
  let earnedCredits = 0;                 // same as totalPassedCredits (for result status)

  const subjectResults = [];

  // ---------- Subject loop ----------
  for (const subject of subjects) {
    const comps = componentMap[subject.subject_id] || [];
    if (!comps.length) continue;

    let totalMarks = 0;
    let maxTotal = 0;
    let isPass = true;

    const breakdown = {
      INTERNAL: 0,
      EXTERNAL: 0,
      ASSIGNMENT: 0,
      ATTENDANCE: 0,
      QUIZ: 0
    };

    for (const comp of comps) {
      const key = `${subject.subject_id}_${comp.component_id}`;
      const marks = marksMap[key] || [];
      const obtained = marks.reduce(
        (sum, m) => sum + Number(m.marks_obtained || 0),
        0
      );

      totalMarks += obtained;
      maxTotal += comp.max_marks;
      breakdown[comp.type] = (breakdown[comp.type] || 0) + obtained;

      if (obtained < comp.min_marks) isPass = false;
    }

    if (maxTotal === 0) continue;

    const percentage = parseFloat(((totalMarks / maxTotal) * 100).toFixed(2));
    const gradeInfo = getGrade(percentage);
    // A missed minimum component is a failed attempt, even when the aggregate
    // percentage would otherwise map to a passing letter grade.
    const grade = isPass ? gradeInfo.grade : "F";
    const gp = isPass ? gradeInfo.gp : 0;
    const credits = subject.credit || 1;

    totalCreditsAll += credits;
    totalWeightedGradePoints += credits * gp;

    if (isPass) {
      earnedCredits += credits;
      totalPassedCredits += credits;
    }

    // Save subject result
    await SubjectResult.create({
      student_id,
      subject_id: subject.subject_id,
      exam_id,
      total_marks: totalMarks,
      percentage,
      grade,
      grade_point: gp,
      is_pass: isPass,
      is_backlog: !isPass
    }, { transaction });

    // ---------- Backlog Logic ----------
    const backlog = await Backlog.findOne({
      where: { student_id, subject_id: subject.subject_id },
      transaction
    });

    if (!isPass) {
      if (!backlog) {
        const newBacklog = await Backlog.create({
          student_id,
          subject_id: subject.subject_id,
          first_failed_exam_id: exam_id,
          total_attempts: 1,
          status: "ACTIVE"
        }, { transaction });
        await BacklogAttempt.create({
          backlog_id: newBacklog.backlog_id,
          exam_id,
          attempt_number: 1,
          result_status: "FAIL"
        }, { transaction });
      } else {
        const next = backlog.total_attempts + 1;
        await backlog.update({ total_attempts: next }, { transaction });
        await BacklogAttempt.create({
          backlog_id: backlog.backlog_id,
          exam_id,
          attempt_number: next,
          result_status: "FAIL"
        }, { transaction });
      }
    } else {
      if (backlog && backlog.status === "ACTIVE") {
        const next = backlog.total_attempts + 1;
        await backlog.update({
          cleared_exam_id: exam_id,
          total_attempts: next,
          status: "CLEARED"
        }, { transaction });
        await BacklogAttempt.create({
          backlog_id: backlog.backlog_id,
          exam_id,
          attempt_number: next,
          result_status: "PASS"
        }, { transaction });
      }
    }

    subjectResults.push({
      subject_id: subject.subject_id,
      credits,
      grade_point: gp,
      ...breakdown,
      total_marks: totalMarks,
      percentage,
      grade,
      is_pass: isPass
    });
  }

  // ---------- SGPA (credit-weighted grade points) ----------
  // Failed subjects contribute zero grade points but still count as attempted
  // credits. This matches the backlog recalculation and the 0–10 grade scale.
  const sgpa = calculateWeightedGpa(totalWeightedGradePoints, totalCreditsAll);

  const resultStatus = earnedCredits === totalCreditsAll ? "PASS" : "FAIL";

  // ---------- CGPA ----------
  const [previousResults, previousSubjectResults] = await Promise.all([
    SemesterResult.findAll({
      where: { student_id, exam_id: { [Op.ne]: exam_id } },
      transaction,
    }),
    SubjectResult.findAll({
      where: { student_id, exam_id: { [Op.ne]: exam_id } },
      include: [
        { model: Subject, attributes: ["credit"] },
        { model: Exam, attributes: ["exam_id"] },
      ],
      transaction,
    }),
  ]);

  // Use the same latest-attempt-per-subject policy as CGPA read endpoints and
  // backlog recalculation. Semester totals alone cannot represent a retake.
  let totalCumulativeCredits = 0;
  let totalCumulativeWeightedGP = 0;
  if (previousSubjectResults.length > 0 || subjectResults.length > 0) {
    const attempts = [
      ...previousSubjectResults.map((result) => toGpaAttempt(result)),
      ...subjectResults.map((result) => toGpaAttempt({ ...result, exam_id })),
    ];
    const cumulative = evaluateRetakeGpaPolicy(attempts);
    totalCumulativeCredits = cumulative.attemptedCredits;
    totalCumulativeWeightedGP = cumulative.totalQualityPoints;
  } else {
    // Backward compatibility for legacy semester-only result rows.
    totalCumulativeCredits = totalCreditsAll;
    totalCumulativeWeightedGP = totalWeightedGradePoints;
    previousResults.forEach((result) => {
      const semCredits = Number(result.total_credits) || 0;
      totalCumulativeCredits += semCredits;
      totalCumulativeWeightedGP += (Number(result.sgpa) || 0) * semCredits;
    });
  }

  const cgpa = calculateWeightedGpa(totalCumulativeWeightedGP, totalCumulativeCredits);

  // ---------- Save semester result ----------
  // total_credits is attempted credit hours; earned_credits is the subset passed.
  await SemesterResult.create({
    student_id,
    exam_id,
    semester,
    academic_year,
    total_credits: totalCreditsAll,
    earned_credits: earnedCredits,
    sgpa,
    cgpa,
    result_status: resultStatus
  }, { transaction });

  return {
    student_id,
    sgpa,
    cgpa,
    resultStatus,
    subjects: subjectResults
  };
};

// ======================
// SINGLE STUDENT RESULT API
// ======================
export const generateStudentResult = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { student_id, exam_id } = req.body;
    if (!student_id || !exam_id) {
      return res.status(400).json({ success: false, message: "student_id and exam_id are required" });
    }

    const result = await generateResultForStudent(student_id, exam_id, t);
    await t.commit();
    res.json({ success: true, data: result });
  } catch (err) {
    await t.rollback();
    const status = err.message === "Result already generated" ? 400 : 500;
    res.status(status).json({ success: false, message: err.message });
  }
};

// ======================
// BULK RESULT GENERATION API
// ======================
export const generateBulkResults = async (req, res) => {
  try {
    const { exam_id, semester } = req.body;
    const course_id = req.user?.course_id;

    if (!exam_id || !semester) {
      return res.status(400).json({ success: false, message: "exam_id and semester are required" });
    }
    if (!course_id) {
      return res.status(403).json({ success: false, message: "Access denied: No course associated" });
    }

    const exam = await Exam.findOne({ where: { exam_id, course_id } });
    if (!exam) throw new Error("Exam not found or not in your course");
    if (exam.status !== "PUBLISHED") throw new Error("Exam is not published");

    const students = await Student.findAll({
      include: [{
        model: Class,
        where: { semester, course_id , academic_year: exam.academic_year },
        required: true,
        attributes: []
      }],
      attributes: ["student_id"]
    });

    if (!students.length) return res.status(404).json({ success: false, message: "No students found" });

    const generated = [];
    const skipped = [];
    const failed = [];

    for (const student of students) {
      const t = await sequelize.transaction();
      try {
        const result = await generateResultForStudent(
          student.student_id,
          exam_id,
          t,
          { skipExisting: true }
        );
        await t.commit();
        if (result) generated.push(student.student_id);
        else skipped.push(student.student_id);
      } catch (err) {
        await t.rollback();
        failed.push({ student_id: student.student_id, error: err.message });
      }
    }

    res.json({
      success: true,
      summary: {
        total: students.length,
        generated: generated.length,
        skipped: skipped.length,
        failed: failed.length
      },
      failed_students: failed
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const findStudentDepartment = async (student) => {
  if (student?.department_id) {
    return Department.findOne({ where: { department_id: student.department_id }, attributes: ["college_id"] });
  }
  if (!student?.course_id) return null;
  const course = await Course.findOne({ where: { course_id: student.course_id }, attributes: ["department_id"] });
  if (!course?.department_id) return null;
  return Department.findOne({ where: { department_id: course.department_id }, attributes: ["college_id"] });
};

// ======================
// GET STUDENT CGPA API
// ======================
export const getStudentCGPA = async (req, res) => {
  try {
    const requestedStudentId = req.params?.student_id || req.query?.student_id;
    const isRegistrar = isRegistrarUser(req.user);
    const isAdmin = isAdminUser(req.user);
    let student;

    if (isStudentUser(req.user)) {
      // Login tokens contain the user id, not necessarily a student_id.
      student = await Student.findOne({ where: { user_id: req.user.uid } });
      if (!student) {
        return res.status(404).json({ success: false, message: "Student profile not found" });
      }
      if (requestedStudentId && String(requestedStudentId) !== String(student.student_id)) {
        return res.status(403).json({ success: false, message: "Access denied" });
      }
    } else if (isAdmin || isRegistrar) {
      if (!requestedStudentId) {
        return res.status(400).json({ success: false, message: "student_id is required for this role" });
      }
      student = await Student.findOne({ where: { student_id: requestedStudentId } });
      if (!student) {
        return res.status(404).json({ success: false, message: "Student profile not found" });
      }

      if (isAdmin && req.user.course_id && student.course_id !== req.user.course_id) {
        return res.status(403).json({ success: false, message: "Access denied: student is outside your course" });
      }
      if (isRegistrar) {
        const collegeId = resolveCollegeScope(req.user, req.query?.college_id);
        if (collegeId) {
          const department = await findStudentDepartment(student);
          if (!department || department.college_id !== collegeId) {
            return res.status(403).json({ success: false, message: "Access denied: student is outside your college" });
          }
        }
      }
    } else {
      return res.status(403).json({ success: false, message: "Access denied" });
    }

    // Read subject attempts as well as semester rows. The latest graded attempt
    // per subject replaces earlier failed attempts in both credits and CGPA.
    const [semesterResults, subjectResults] = await Promise.all([
      SemesterResult.findAll({
        where: { student_id: student.student_id },
        order: [["semester", "ASC"]],
      }),
      SubjectResult.findAll({
        where: { student_id: student.student_id },
        include: [
          { model: Subject, attributes: ["credit"] },
          { model: Exam, attributes: ["exam_id", "semester", "academic_year"] },
        ],
      }),
    ]);

    let cumulativeGpa = 0;
    let countedCourses = semesterResults.length;
    let attemptedCredits = 0;
    let earnedCredits = 0;

    if (subjectResults.length > 0) {
      const cumulative = evaluateRetakeGpaPolicy(subjectResults.map((result) => toGpaAttempt(result)));
      cumulativeGpa = cumulative.cumulativeGpa;
      countedCourses = cumulative.countedCourses;
      attemptedCredits = cumulative.attemptedCredits;
      earnedCredits = cumulative.earnedCredits;
    } else {
      // Legacy rows may not have SubjectResult records; retain a readable CGPA
      // instead of dropping those students from the endpoint entirely.
      let totalWeightedGP = 0;
      semesterResults.forEach((result) => {
        const semCredits = Number(result.total_credits) || 0;
        attemptedCredits += semCredits;
        earnedCredits += Number(result.earned_credits) || 0;
        totalWeightedGP += (Number(result.sgpa) || 0) * semCredits;
      });
      cumulativeGpa = calculateWeightedGpa(totalWeightedGP, attemptedCredits);
    }

    const result = {
      student_id: student.student_id,
      name: student.name,
      cumulativeGpa,
      countedCourses,
      attemptedCredits,
      earnedCredits,
    };
    
    res.json({ success: true, data: result });
  } catch (error) {
    console.error("GetStudentCGPA Error:", error);
    res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode ? error.message : "Internal server error",
    });
  }
};