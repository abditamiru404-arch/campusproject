import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import {
  sequelize,
  ClassSection,
  AcademicTerm,
  Course,
  Student,
  Enrollment,
} from "../src/models/index.js";
import { enrollStudentInSection, updateOrDropEnrollment } from "../src/services/enrollmentService.js";
import {
  createOrUpdateAssessment,
  upsertAssessmentMarks,
  saveSessionAttendance,
} from "../src/services/teachingService.js";
import { getAcademicHierarchy } from "../src/services/hierarchyQueryService.js";
import { requireActiveTermForWrite } from "../src/middleware/termLockMiddleware.js";
import { ensureSeededDb } from "./helpers/testDb.js";

// On SQLite (CI / local dev without MySQL) the 3NF demo dataset has to be
// created before these tests can read it. No-op against MySQL.
before(async () => {
  await ensureSeededDb();
});

after(async () => {
  await sequelize.close();
});

test("Phase 3 requireActiveTermForWrite blocks POST on closed term with 403 TERM_READ_ONLY", () => {
  const middleware = requireActiveTermForWrite("GRADING");
  const req = { method: "POST", term: { status: "closed", is_active: false } };
  let statusCode = 200;
  let body = null;
  const res = {
    status(c) {
      statusCode = c;
      return this;
    },
    json(p) {
      body = p;
      return this;
    },
  };
  let nextCalled = false;
  middleware(req, res, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, false);
  assert.equal(statusCode, 403);
  assert.equal(body.code, "TERM_READ_ONLY");
});

test("Phase 3 enrollStudentInSection enforces prerequisite and duplicate checks", async () => {
  const student = await Student.findOne({ where: { student_number: "HIT/UG/001/18" } });
  const dbCourse = await Course.findOne({ where: { course_code: "ECEG-5162" } });
  const dbSection = await ClassSection.findOne({ where: { course_id: dbCourse.course_id } });

  // Student failed ECEG-2101 and is retaking it, so ECEG-5162 prerequisite is not yet completed
  await assert.rejects(
    () => enrollStudentInSection({ studentId: student.student_id, sectionId: dbSection.section_id }),
    { statusCode: 422, code: "PREREQUISITE_MISSING" }
  );

  // Duplicate enrollment in retake section should throw 409 DUPLICATE_ENROLLMENT
  const introCourse = await Course.findOne({ where: { course_code: "ECEG-2101" } });
  const activeTerm = await AcademicTerm.findOne({ where: { is_active: true } });
  const retakeSection = await ClassSection.findOne({
    where: { course_id: introCourse.course_id, term_id: activeTerm.term_id },
  });

  await assert.rejects(
    () => enrollStudentInSection({ studentId: student.student_id, sectionId: retakeSection.section_id }),
    { statusCode: 409, code: "DUPLICATE_ENROLLMENT" }
  );
});

test("Phase 3 teachingService enforces closed-term lock, weight <= 100%, score bounds, and attendance upsert", async () => {
  const closedTerm = await AcademicTerm.findOne({ where: { status: "closed" } });
  const closedSection = await ClassSection.findOne({
    where: { term_id: closedTerm.term_id },
    include: [{ model: AcademicTerm }],
  });

  await assert.rejects(
    () =>
      createOrUpdateAssessment({
        section: closedSection,
        title: "Blocked Quiz",
        maxScore: 10,
        weightPercentage: 10,
      }),
    { statusCode: 403, code: "TERM_READ_ONLY" }
  );

  const activeTerm = await AcademicTerm.findOne({ where: { is_active: true } });
  const activeSection = await ClassSection.findOne({
    where: { term_id: activeTerm.term_id, enrolled_count: 1 },
    include: [{ model: AcademicTerm }],
  });
  const activeEnrollment = await Enrollment.findOne({
    where: { section_id: activeSection.section_id, enrollment_status: "enrolled" },
  });

  // Weight > 100% rejected (Midterm is already 30%)
  await assert.rejects(
    () =>
      createOrUpdateAssessment({
        section: activeSection,
        title: "Overweight Final",
        maxScore: 100,
        weightPercentage: 80,
      }),
    { statusCode: 400, code: "WEIGHT_EXCEEDED" }
  );

  // Score > max_score rejected
  await assert.rejects(
    () =>
      upsertAssessmentMarks({
        section: activeSection,
        assessmentId: 1,
        entries: [{ enrollment_id: activeEnrollment.enrollment_id, score: 999 }],
      }),
    { statusCode: 400, code: "SCORE_OUT_OF_RANGE" }
  );

  // Attendance upsert returns summary counts
  const attRes = await saveSessionAttendance({
    section: activeSection,
    sessionDate: "2026-10-01",
    entries: [{ enrollment_id: activeEnrollment.enrollment_id, status: "present" }],
  });
  assert.equal(attRes.summary.present, 1);
});

test("Phase 3 getAcademicHierarchy returns paginated hierarchical sections", async () => {
  const res = await getAcademicHierarchy({ page: 1, limit: 10 });
  assert.ok(res.data.length >= 1);
  assert.ok(res.pagination.total >= res.data.length);
  assert.ok(res.data[0].Phase1AcademicTerm.Phase1AcademicYear.year_label);
  assert.ok(res.data[0].Phase1Course.Phase1Department.Phase1College.college_code);
});
