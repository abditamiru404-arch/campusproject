/**
 * Phase 2: Lifecycle State Rules & Active vs. Closed Semester Locks
 * Shared domain policy module for Term, Student, Enrollment, Assessment, and Retake/GPA rules.
 */

export class LifecycleError extends Error {
  constructor(message, statusCode = 400, code = "LIFECYCLE_VIOLATION") {
    super(message);
    this.name = "LifecycleError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export const TERM_TRANSITIONS = {
  upcoming: ["active"],
  active: ["closed"],
  closed: [], // Terminal immutable archive state
};

export const STUDENT_STATUS_TRANSITIONS = {
  active: ["probation", "suspended", "withdrawn", "graduated"],
  probation: ["active", "suspended", "withdrawn", "graduated"],
  suspended: ["active", "probation", "withdrawn"],
  withdrawn: ["active"],
  graduated: [], // Terminal state
};

export const ENROLLMENT_STATUS_TRANSITIONS = {
  pending: ["enrolled", "dropped"],
  enrolled: ["dropped", "completed", "failed"],
  dropped: [],
  completed: [],
  failed: [], // Retake creates a new Enrollment in a new ClassSection
};

export const INELIGIBLE_ENROLLMENT_STATUSES = new Set([
  "suspended",
  "withdrawn",
  "graduated",
]);

/**
 * Validates AcademicTerm state transition: upcoming -> active -> closed.
 */
export const assertTermTransitionAllowed = (currentStatus, nextStatus) => {
  if (currentStatus === nextStatus) return true;
  const allowed = TERM_TRANSITIONS[currentStatus] || [];
  if (!allowed.includes(nextStatus)) {
    throw new LifecycleError(
      `Invalid term transition from '${currentStatus}' to '${nextStatus}'. Allowed: ${
        allowed.length ? allowed.join(", ") : "none (closed term is immutable)"
      }`,
      409,
      "INVALID_TERM_TRANSITION"
    );
  }
  return true;
};

/**
 * Validates Student enrollment_status transition.
 */
export const assertStudentTransitionAllowed = (currentStatus, nextStatus) => {
  if (currentStatus === nextStatus) return true;
  const allowed = STUDENT_STATUS_TRANSITIONS[currentStatus] || [];
  if (!allowed.includes(nextStatus)) {
    throw new LifecycleError(
      `Invalid student status transition from '${currentStatus}' to '${nextStatus}'`,
      409,
      "INVALID_STUDENT_TRANSITION"
    );
  }
  return true;
};

/**
 * Enforces Active vs. Closed vs. Upcoming semester write locks.
 * @param {object} term - { status, is_active, registration_open }
 * @param {"READ"|"PLANNING"|"ENROLLMENT"|"GRADING"|"ATTENDANCE"} operation
 */
export const assertTermAllowsMutation = (term, operation = "GRADING") => {
  if (operation === "READ") return true;

  if (!term) {
    throw new LifecycleError("Academic term not found", 404, "TERM_NOT_FOUND");
  }

  const termStatus = term.status || (term.is_active ? "active" : "closed");

  if (termStatus === "closed" || (!term.is_active && termStatus !== "upcoming")) {
    throw new LifecycleError(
      "Closed semester is locked in Read-Only Archive mode; historical records cannot be modified",
      403,
      "TERM_READ_ONLY"
    );
  }

  if (termStatus === "upcoming") {
    if (operation === "PLANNING") return true;
    throw new LifecycleError(
      "Upcoming semester is not yet active for enrollment, attendance, or grading",
      422,
      "TERM_NOT_ACTIVE"
    );
  }

  if (operation === "ENROLLMENT" && term.registration_open === false) {
    throw new LifecycleError(
      "Course registration window is closed for this semester",
      422,
      "REGISTRATION_CLOSED"
    );
  }

  return true;
};

/**
 * Checks whether a student's lifecycle status permits enrolling in a term.
 */
export const assertStudentEligibleToEnroll = (student, term, isRegistrarOverride = false) => {
  assertTermAllowsMutation(term, isRegistrarOverride ? "GRADING" : "ENROLLMENT");

  const status = student?.enrollment_status || student?.academic_status || "active";
  if (INELIGIBLE_ENROLLMENT_STATUSES.has(status) && !isRegistrarOverride) {
    throw new LifecycleError(
      `Students with '${status}' standing cannot register for new courses`,
      403,
      "STUDENT_INELIGIBLE"
    );
  }
  return true;
};

/**
 * Validates that total SectionAssessment weights in a section never exceed 100%.
 */
export const assertAssessmentWeightValid = (existingWeights = [], newWeight = 0) => {
  const existingSum = existingWeights.reduce((sum, w) => sum + Number(w || 0), 0);
  const candidate = Number(newWeight);
  if (Number.isNaN(candidate) || candidate <= 0 || candidate > 100) {
    throw new LifecycleError("Assessment weight must be > 0 and <= 100", 400, "INVALID_WEIGHT");
  }
  if (existingSum + candidate > 100.001) {
    throw new LifecycleError(
      `Total assessment weight (${existingSum}% + ${candidate}%) cannot exceed 100%`,
      400,
      "WEIGHT_EXCEEDED"
    );
  }
  return true;
};

/**
 * Validates 0 <= score <= max_score.
 */
export const assertScoreInBounds = (score, maxScore) => {
  const numScore = Number(score);
  const numMax = Number(maxScore);
  if (Number.isNaN(numScore) || numScore < 0 || numScore > numMax) {
    throw new LifecycleError(
      `Score (${score}) must be between 0 and ${numMax}`,
      400,
      "SCORE_OUT_OF_RANGE"
    );
  }
  return true;
};

/**
 * Evaluates multi-semester retake GPA policy:
 * All historical attempts remain in Enrollments, while the latest graded attempt per course
 * contributes to cumulative GPA and earned credits.
 * @param {Array<{ course_id: number|string, credit_hours: number, grade_points: number|null, enrollment_status: string, term_id: number }>} attempts
 */
export const calculateWeightedGpa = (weightedGradePoints, credits) => {
  const totalCredits = Number(credits);
  const qualityPoints = Number(weightedGradePoints);
  if (!Number.isFinite(totalCredits) || !Number.isFinite(qualityPoints) || totalCredits <= 0 || qualityPoints < 0) {
    return 0;
  }
  return Number((qualityPoints / totalCredits).toFixed(2));
};

/** Convert SubjectResult/Enrollment-shaped rows to the retake policy shape. */
export const toGpaAttempt = (attempt = {}) => {
  const rawStatus = attempt.enrollment_status;
  const normalizedStatus = rawStatus ? String(rawStatus).trim().toLowerCase() : null;
  const status = ["passed", "pass", "complete", "completed"].includes(normalizedStatus)
    ? "completed"
    : ["fail", "failed"].includes(normalizedStatus)
      ? "failed"
      : normalizedStatus;
  const isPassed = attempt.is_pass === true || attempt.is_pass === 1 || attempt.is_pass === "true" || attempt.is_pass === "1";
  const isFailed = attempt.is_pass === false || attempt.is_pass === 0 || attempt.is_pass === "false" || attempt.is_pass === "0";
  return {
    course_id: attempt.course_id ?? attempt.subject_id,
    credit_hours: attempt.credit_hours ?? attempt.credits ?? attempt.credit ?? attempt.Subject?.credit ?? 1,
    grade_points: attempt.grade_points ?? attempt.grade_point ?? null,
    enrollment_status: status || (isPassed ? "completed" : isFailed ? "failed" : null),
    term_id: attempt.term_id ?? attempt.Exam?.exam_id ?? attempt.exam_id ?? attempt.semester ?? 0,
  };
};

/**
 * Evaluates multi-semester retake GPA policy:
 * All historical attempts remain in Enrollments, while the latest graded attempt per course
 * contributes to cumulative GPA and earned credits.
 * @param {Array<{ course_id: number|string, credit_hours: number, grade_points: number|null, enrollment_status: string, term_id: number }>} attempts
 */
export const evaluateRetakeGpaPolicy = (attempts = []) => {
  const latestByCourse = new Map();
  for (const rawAttempt of attempts) {
    const att = toGpaAttempt(rawAttempt);
    if (!["completed", "failed"].includes(att.enrollment_status)) continue;
    if (att.grade_points === null || att.grade_points === undefined || att.grade_points === "") continue;
    if (att.course_id === null || att.course_id === undefined) continue;
    // Failed attempts never contribute quality points, including legacy rows
    // that may have stored a nonzero grade point alongside is_pass = false.
    const gradePoints = att.enrollment_status === "failed" ? 0 : Number(att.grade_points);
    const credits = Number(att.credit_hours);
    if (!Number.isFinite(gradePoints) || !Number.isFinite(credits) || credits < 0) continue;
    const termId = Number(att.term_id);
    const normalized = { ...att, grade_points: gradePoints, credit_hours: credits, term_id: Number.isFinite(termId) ? termId : 0 };
    const courseKey = String(att.course_id);
    const prev = latestByCourse.get(courseKey);
    if (!prev || normalized.term_id >= prev.term_id) {
      latestByCourse.set(courseKey, normalized);
    }
  }

  let totalCredits = 0;
  let earnedCredits = 0;
  let totalQualityPoints = 0;

  for (const att of latestByCourse.values()) {
    const credits = att.credit_hours;
    const gp = att.grade_points;
    totalCredits += credits;
    totalQualityPoints += credits * gp;
    if (att.enrollment_status === "completed") {
      earnedCredits += credits;
    }
  }

  return {
    countedCourses: latestByCourse.size,
    attemptedCredits: Number(totalCredits.toFixed(2)),
    earnedCredits: Number(earnedCredits.toFixed(2)),
    totalQualityPoints: Number(totalQualityPoints.toFixed(2)),
    cumulativeGpa: calculateWeightedGpa(totalQualityPoints, totalCredits),
  };
};
