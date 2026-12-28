import test from "node:test";
import assert from "node:assert/strict";
import {
  assertTermTransitionAllowed,
  assertStudentTransitionAllowed,
  assertTermAllowsMutation,
  assertStudentEligibleToEnroll,
  assertAssessmentWeightValid,
  assertScoreInBounds,
  evaluateRetakeGpaPolicy,
} from "../src/policies/lifecyclePolicy.js";

test("Phase 2 AcademicTerm transitions follow upcoming -> active -> closed and block closed reversals", () => {
  assert.equal(assertTermTransitionAllowed("upcoming", "active"), true);
  assert.equal(assertTermTransitionAllowed("active", "closed"), true);
  assert.throws(() => assertTermTransitionAllowed("closed", "active"), {
    statusCode: 409,
    code: "INVALID_TERM_TRANSITION",
  });
  assert.throws(() => assertTermTransitionAllowed("upcoming", "closed"), {
    statusCode: 409,
    code: "INVALID_TERM_TRANSITION",
  });
});

test("Phase 2 Student lifecycle transitions block leaving terminal graduated state", () => {
  assert.equal(assertStudentTransitionAllowed("active", "probation"), true);
  assert.equal(assertStudentTransitionAllowed("probation", "active"), true);
  assert.throws(() => assertStudentTransitionAllowed("graduated", "active"), {
    statusCode: 409,
    code: "INVALID_STUDENT_TRANSITION",
  });
});

test("Phase 2 assertTermAllowsMutation enforces Read-Only lock on closed semesters", () => {
  const closedTerm = { status: "closed", is_active: false, registration_open: false };
  assert.equal(assertTermAllowsMutation(closedTerm, "READ"), true);
  assert.throws(() => assertTermAllowsMutation(closedTerm, "GRADING"), {
    statusCode: 403,
    code: "TERM_READ_ONLY",
  });
  assert.throws(() => assertTermAllowsMutation(closedTerm, "ENROLLMENT"), {
    statusCode: 403,
    code: "TERM_READ_ONLY",
  });

  const upcomingTerm = { status: "upcoming", is_active: false, registration_open: false };
  assert.equal(assertTermAllowsMutation(upcomingTerm, "PLANNING"), true);
  assert.throws(() => assertTermAllowsMutation(upcomingTerm, "GRADING"), {
    statusCode: 422,
    code: "TERM_NOT_ACTIVE",
  });

  const activeClosedReg = { status: "active", is_active: true, registration_open: false };
  assert.equal(assertTermAllowsMutation(activeClosedReg, "GRADING"), true);
  assert.throws(() => assertTermAllowsMutation(activeClosedReg, "ENROLLMENT"), {
    statusCode: 422,
    code: "REGISTRATION_CLOSED",
  });
});

test("Phase 2 assertStudentEligibleToEnroll blocks suspended/withdrawn students without registrar override", () => {
  const activeTerm = { status: "active", is_active: true, registration_open: true };
  assert.equal(assertStudentEligibleToEnroll({ enrollment_status: "active" }, activeTerm), true);
  assert.throws(
    () => assertStudentEligibleToEnroll({ enrollment_status: "suspended" }, activeTerm),
    { statusCode: 403, code: "STUDENT_INELIGIBLE" }
  );
  assert.equal(
    assertStudentEligibleToEnroll({ enrollment_status: "suspended" }, activeTerm, true),
    true
  );
});

test("Phase 2 assessment weight and score bounds reject >100% weight and out-of-range marks", () => {
  assert.equal(assertAssessmentWeightValid([30, 30], 40), true);
  assert.throws(() => assertAssessmentWeightValid([60, 25], 20), {
    statusCode: 400,
    code: "WEIGHT_EXCEEDED",
  });
  assert.equal(assertScoreInBounds(27.5, 30), true);
  assert.throws(() => assertScoreInBounds(31, 30), {
    statusCode: 400,
    code: "SCORE_OUT_OF_RANGE",
  });
});

test("Phase 2 evaluateRetakeGpaPolicy replaces failed attempt with latest completed retake in CGPA", () => {
  const result = evaluateRetakeGpaPolicy([
    { course_id: 101, credit_hours: 3, grade_points: 0.0, enrollment_status: "failed", term_id: 1 },
    { course_id: 101, credit_hours: 3, grade_points: 4.0, enrollment_status: "completed", term_id: 2 },
    { course_id: 102, credit_hours: 3, grade_points: 3.0, enrollment_status: "completed", term_id: 2 },
  ]);
  assert.equal(result.countedCourses, 2);
  assert.equal(result.earnedCredits, 6);
  assert.equal(result.cumulativeGpa, 3.5);
});
