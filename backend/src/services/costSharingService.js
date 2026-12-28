import crypto from "crypto";
import { sequelize } from "../config/db.js";
import {
  CostSharingAgreement,
  BENEFICIARY_STATUSES,
  SERVICE_TYPES,
  COST_SHARING_SEMESTERS,
  CLEARANCE_STATUSES,
} from "../model/CostSharingAgreement.js";
import { Student } from "../model/Student.js";

export class CostSharingError extends Error {
  constructor(message, statusCode = 400, code = "COST_SHARING_ERROR", details = null) {
    super(message);
    this.name = "CostSharingError";
    this.statusCode = statusCode;
    this.code = code;
    if (details) this.details = details;
  }
}

/**
 * Convert a decimal monetary value (string or number) to integer cents.
 * Rejects missing, NaN, infinite, malformed, or negative values.
 */
export function parseMoneyToCents(value, fieldName = "amount") {
  if (value === undefined || value === null || value === "") {
    throw new CostSharingError(`${fieldName} is required`, 400, "INVALID_AMOUNT");
  }
  const str = String(value).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(str)) {
    throw new CostSharingError(
      `${fieldName} must be a non-negative decimal with up to 2 decimal places`,
      400,
      "INVALID_AMOUNT"
    );
  }
  const [whole, frac = ""] = str.split(".");
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents) || cents < 0) {
    throw new CostSharingError(`${fieldName} is out of valid range`, 400, "INVALID_AMOUNT");
  }
  return cents;
}

export function centsToDecimalString(cents) {
  const safe = Math.trunc(cents);
  const whole = Math.floor(safe / 100);
  const frac = String(Math.abs(safe % 100)).padStart(2, "0");
  return `${whole}.${frac}`;
}

/**
 * Always computes total obligation server-side using integer cents.
 * Ignores any client-supplied total_obligation.
 */
export function calculateTotalObligation(tuitionCost, foodCost, dormitoryCost) {
  const tuitionCents = parseMoneyToCents(tuitionCost, "tuition_cost");
  const foodCents = parseMoneyToCents(foodCost, "food_cost");
  const dormitoryCents = parseMoneyToCents(dormitoryCost, "dormitory_cost");
  const totalCents = tuitionCents + foodCents + dormitoryCents;
  return {
    tuition_cost: centsToDecimalString(tuitionCents),
    food_cost: centsToDecimalString(foodCents),
    dormitory_cost: centsToDecimalString(dormitoryCents),
    total_obligation: centsToDecimalString(totalCents),
  };
}

/**
 * Normalizes common semester representations (e.g. "I", "II", "1", "2", "Semester I")
 * into canonical cost-sharing enum values ("I" | "II").
 */
export function normalizeSemester(input) {
  if (input === undefined || input === null) return null;
  const raw = String(input).trim().toUpperCase().replace(/^SEMESTER\s+/, "");
  // Roman/arabic numerals, ordinal words and the SIS `semesters.term`
  // vocabulary (Fall / Spring) all describe the same two halves of a year.
  if (raw === "I" || raw === "1" || raw === "FIRST" || raw === "FALL" || raw === "AUTUMN") return "I";
  if (raw === "II" || raw === "2" || raw === "SECOND" || raw === "SPRING") return "II";
  return null;
}

/**
 * Canonicalises an academic year to `YYYY/YYYY`.
 *
 * The cost-sharing tables store `2026/2027`, while the SIS `semesters` table
 * stores `2026-2027`; both describe the same year. Reading paths accept either
 * separator so the enrollment gate (`semesters.academic_year`) can be compared
 * with an agreement written in the canonical cost-sharing form. Write paths keep
 * using `validateAcademicYear`, which stays strict.
 *
 * @returns {string|null} canonical year, or null when the value is not a valid
 *   consecutive-year pair.
 */
export function normalizeAcademicYear(input) {
  if (input === undefined || input === null) return null;
  const raw = String(input).trim().replace(/\s+/g, "");
  const match = raw.match(/^(\d{4})[/-](\d{4})$/);
  if (!match) return null;
  const startYear = Number(match[1]);
  const endYear = Number(match[2]);
  if (endYear !== startYear + 1) return null;
  return `${startYear}/${endYear}`;
}

export function validateAcademicYear(academicYear) {
  if (!academicYear || typeof academicYear !== "string") {
    throw new CostSharingError("academic_year is required", 400, "INVALID_ACADEMIC_YEAR");
  }
  const trimmed = academicYear.trim();
  if (!/^\d{4}\/\d{4}$/.test(trimmed)) {
    throw new CostSharingError(
      "academic_year must match format YYYY/YYYY (e.g. 2026/2027)",
      400,
      "INVALID_ACADEMIC_YEAR"
    );
  }
  const [startYear, endYear] = trimmed.split("/").map(Number);
  if (endYear !== startYear + 1) {
    throw new CostSharingError(
      "academic_year end year must be exactly one year after start year",
      400,
      "INVALID_ACADEMIC_YEAR"
    );
  }
  return trimmed;
}

function assertEnum(value, allowed, fieldName) {
  if (!allowed.includes(value)) {
    throw new CostSharingError(
      `Invalid ${fieldName}. Allowed values: ${allowed.join(", ")}`,
      400,
      "INVALID_ENUM"
    );
  }
}

export function generateAgreementId(academicYear) {
  const yearPrefix = String(academicYear).slice(0, 4);
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `CS-${yearPrefix}-${rand}`;
}

export function evaluateClearanceRecord(agreement, studentId, academicYear, semester) {
  const canonicalYear = normalizeAcademicYear(academicYear) || academicYear;
  const normalizedSemester = normalizeSemester(semester);
  if (!normalizedSemester) {
    return {
      eligible: false,
      code: "INVALID_SEMESTER",
      message: "Invalid target semester. Expected I or II.",
      academic_year: canonicalYear,
      semester,
    };
  }

  if (!agreement) {
    return {
      eligible: false,
      code: "COST_SHARING_MISSING",
      message: `No cost-sharing agreement found for ${canonicalYear} Semester ${normalizedSemester}.`,
      academic_year: canonicalYear,
      semester: normalizedSemester,
    };
  }

  if (
    agreement.student_id !== studentId ||
    agreement.academic_year !== canonicalYear ||
    agreement.semester !== normalizedSemester
  ) {
    return {
      eligible: false,
      code: "COST_SHARING_PERIOD_MISMATCH",
      message: `Cost-sharing agreement does not match student ${studentId} for ${canonicalYear} Semester ${normalizedSemester}.`,
      academic_year: canonicalYear,
      semester: normalizedSemester,
      agreement_id: agreement.agreement_id,
    };
  }

  if (!agreement.agreement_signed) {
    return {
      eligible: false,
      code: "COST_SHARING_UNSIGNED",
      message: `Cost-sharing agreement for ${canonicalYear} Semester ${normalizedSemester} has not been signed.`,
      academic_year: canonicalYear,
      semester: normalizedSemester,
      agreement_id: agreement.agreement_id,
      agreement_signed: false,
      clearance_status: agreement.clearance_status,
    };
  }

  if (agreement.clearance_status === "HOLD") {
    return {
      eligible: false,
      code: "COST_SHARING_HOLD",
      message: `Cost-sharing clearance for ${canonicalYear} Semester ${normalizedSemester} is on HOLD.`,
      academic_year: canonicalYear,
      semester: normalizedSemester,
      agreement_id: agreement.agreement_id,
      agreement_signed: true,
      clearance_status: "HOLD",
    };
  }

  if (agreement.clearance_status !== "APPROVED") {
    return {
      eligible: false,
      code: "COST_SHARING_PENDING",
      message: `Cost-sharing clearance for ${canonicalYear} Semester ${normalizedSemester} is PENDING approval.`,
      academic_year: canonicalYear,
      semester: normalizedSemester,
      agreement_id: agreement.agreement_id,
      agreement_signed: true,
      clearance_status: agreement.clearance_status,
    };
  }

  return {
    eligible: true,
    code: "COST_SHARING_APPROVED",
    message: `Cost-sharing clearance approved for ${canonicalYear} Semester ${normalizedSemester}.`,
    academic_year: canonicalYear,
    semester: normalizedSemester,
    agreement_id: agreement.agreement_id,
    agreement_signed: true,
    clearance_status: "APPROVED",
    total_obligation: String(agreement.total_obligation),
  };
}

export function buildCumulativeSummary(agreements, student = null) {
  let tuitionCents = 0;
  let foodCents = 0;
  let dormitoryCents = 0;
  let totalCents = 0;

  let pendingCount = 0;
  let holdCount = 0;
  let approvedCount = 0;
  let signedCount = 0;
  const academicYearsSet = new Set();

  const semesterAgreements = agreements.map((a) => {
    const t = parseMoneyToCents(a.tuition_cost, "tuition_cost");
    const f = parseMoneyToCents(a.food_cost, "food_cost");
    const d = parseMoneyToCents(a.dormitory_cost, "dormitory_cost");
    const rowTotal = t + f + d;

    tuitionCents += t;
    foodCents += f;
    dormitoryCents += d;
    totalCents += rowTotal;

    academicYearsSet.add(a.academic_year);
    if (a.agreement_signed) signedCount += 1;
    if (a.clearance_status === "PENDING") pendingCount += 1;
    if (a.clearance_status === "HOLD") holdCount += 1;
    if (a.clearance_status === "APPROVED") approvedCount += 1;

    return {
      agreement_id: a.agreement_id,
      academic_year: a.academic_year,
      semester: a.semester,
      beneficiary_status: a.beneficiary_status,
      food_service_type: a.food_service_type,
      dormitory_service_type: a.dormitory_service_type,
      tuition_cost: centsToDecimalString(t),
      food_cost: centsToDecimalString(f),
      dormitory_cost: centsToDecimalString(d),
      total_obligation: centsToDecimalString(rowTotal),
      agreement_signed: Boolean(a.agreement_signed),
      clearance_status: a.clearance_status,
    };
  });

  return {
    student_id: student?.student_id || agreements[0]?.student_id || null,
    student_name: student?.name || null,
    note: "Cumulative figures represent total agreed cost-sharing obligations, not unpaid balances or reconciled debt.",
    agreement_count: agreements.length,
    academic_years_covered: Array.from(academicYearsSet).sort(),
    signed_agreements: signedCount,
    pending_agreements: pendingCount,
    hold_agreements: holdCount,
    approved_agreements: approvedCount,
    tuition_obligation_total: centsToDecimalString(tuitionCents),
    food_obligation_total: centsToDecimalString(foodCents),
    dormitory_obligation_total: centsToDecimalString(dormitoryCents),
    total_obligation: centsToDecimalString(totalCents),
    semester_agreements: semesterAgreements,
  };
}

export async function createAgreement(payload, actorUserId) {
  const academicYear = validateAcademicYear(payload.academic_year);
  const semester = normalizeSemester(payload.semester);
  if (!semester || !COST_SHARING_SEMESTERS.includes(semester)) {
    throw new CostSharingError("semester must be I or II", 400, "INVALID_SEMESTER");
  }

  assertEnum(payload.beneficiary_status, BENEFICIARY_STATUSES, "beneficiary_status");
  assertEnum(payload.food_service_type, SERVICE_TYPES, "food_service_type");
  assertEnum(payload.dormitory_service_type, SERVICE_TYPES, "dormitory_service_type");

  if (!payload.student_id) {
    throw new CostSharingError("student_id is required", 400, "MISSING_STUDENT_ID");
  }

  const amounts = calculateTotalObligation(
    payload.tuition_cost ?? 0,
    payload.food_cost ?? 0,
    payload.dormitory_cost ?? 0
  );

  const transaction = await sequelize.transaction();
  try {
    const student = await Student.findOne({
      where: { student_id: payload.student_id },
      transaction,
    });
    if (!student) {
      throw new CostSharingError("Student not found", 404, "STUDENT_NOT_FOUND");
    }

    const existing = await CostSharingAgreement.findOne({
      where: {
        student_id: payload.student_id,
        academic_year: academicYear,
        semester,
      },
      transaction,
    });
    if (existing) {
      throw new CostSharingError(
        `Cost-sharing agreement already exists for ${payload.student_id} in ${academicYear} Semester ${semester}`,
        409,
        "DUPLICATE_AGREEMENT"
      );
    }

    const agreement = await CostSharingAgreement.create(
      {
        agreement_id: generateAgreementId(academicYear),
        student_id: payload.student_id,
        academic_year: academicYear,
        semester,
        beneficiary_status: payload.beneficiary_status,
        food_service_type: payload.food_service_type,
        dormitory_service_type: payload.dormitory_service_type,
        ...amounts,
        agreement_signed: false,
        clearance_status: "PENDING",
        created_by: actorUserId || null,
        updated_by: actorUserId || null,
        remarks: payload.remarks || null,
      },
      { transaction }
    );

    await transaction.commit();
    return agreement;
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

export async function updateAgreement(agreementId, payload, actorUserId) {
  const transaction = await sequelize.transaction();
  try {
    const agreement = await CostSharingAgreement.findOne({
      where: { agreement_id: agreementId },
      lock: transaction.LOCK.UPDATE,
      transaction,
    });

    if (!agreement) {
      throw new CostSharingError("Cost-sharing agreement not found", 404, "AGREEMENT_NOT_FOUND");
    }

    const nextBeneficiary = payload.beneficiary_status ?? agreement.beneficiary_status;
    const nextFoodService = payload.food_service_type ?? agreement.food_service_type;
    const nextDormService = payload.dormitory_service_type ?? agreement.dormitory_service_type;

    assertEnum(nextBeneficiary, BENEFICIARY_STATUSES, "beneficiary_status");
    assertEnum(nextFoodService, SERVICE_TYPES, "food_service_type");
    assertEnum(nextDormService, SERVICE_TYPES, "dormitory_service_type");

    const nextAmounts = calculateTotalObligation(
      payload.tuition_cost !== undefined ? payload.tuition_cost : agreement.tuition_cost,
      payload.food_cost !== undefined ? payload.food_cost : agreement.food_cost,
      payload.dormitory_cost !== undefined ? payload.dormitory_cost : agreement.dormitory_cost
    );

    const materialChange =
      nextBeneficiary !== agreement.beneficiary_status ||
      nextFoodService !== agreement.food_service_type ||
      nextDormService !== agreement.dormitory_service_type ||
      nextAmounts.tuition_cost !== centsToDecimalString(parseMoneyToCents(agreement.tuition_cost)) ||
      nextAmounts.food_cost !== centsToDecimalString(parseMoneyToCents(agreement.food_cost)) ||
      nextAmounts.dormitory_cost !== centsToDecimalString(parseMoneyToCents(agreement.dormitory_cost));

    const updates = {
      beneficiary_status: nextBeneficiary,
      food_service_type: nextFoodService,
      dormitory_service_type: nextDormService,
      ...nextAmounts,
      updated_by: actorUserId || null,
      remarks: payload.remarks !== undefined ? payload.remarks : agreement.remarks,
    };

    // Material changes invalidate previous signing and approval so re-signing & re-clearance are required
    if (materialChange && (agreement.agreement_signed || agreement.clearance_status === "APPROVED")) {
      updates.agreement_signed = false;
      updates.signed_by = null;
      updates.signed_at = null;
      updates.clearance_status = "PENDING";
      updates.cleared_by = null;
      updates.cleared_at = null;
    }

    await agreement.update(updates, { transaction });
    await transaction.commit();
    return agreement;
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

export async function listAgreements(filters = {}) {
  const where = {};
  if (filters.student_id) where.student_id = filters.student_id;
  if (filters.academic_year) {
    const canonicalYear = normalizeAcademicYear(filters.academic_year);
    if (!canonicalYear) {
      throw new CostSharingError(
        "academic_year must match format YYYY/YYYY (e.g. 2026/2027)",
        400,
        "INVALID_ACADEMIC_YEAR"
      );
    }
    where.academic_year = canonicalYear;
  }
  if (filters.semester) {
    const normalized = normalizeSemester(filters.semester);
    if (!normalized) {
      throw new CostSharingError("Invalid semester filter", 400, "INVALID_SEMESTER");
    }
    where.semester = normalized;
  }
  if (filters.clearance_status) {
    assertEnum(filters.clearance_status, CLEARANCE_STATUSES, "clearance_status");
    where.clearance_status = filters.clearance_status;
  }

  return CostSharingAgreement.findAll({
    where,
    include: [{ model: Student, as: "student", attributes: ["student_id", "name", "department_id"] }],
    order: [["academic_year", "DESC"], ["semester", "DESC"], ["createdAt", "DESC"]],
  });
}

export async function getAgreementById(agreementId) {
  const agreement = await CostSharingAgreement.findOne({
    where: { agreement_id: agreementId },
    include: [{ model: Student, as: "student", attributes: ["student_id", "name", "department_id"] }],
  });
  if (!agreement) {
    throw new CostSharingError("Cost-sharing agreement not found", 404, "AGREEMENT_NOT_FOUND");
  }
  return agreement;
}

export async function signAgreement(agreementId, actorUserId) {
  const transaction = await sequelize.transaction();
  try {
    const agreement = await CostSharingAgreement.findOne({
      where: { agreement_id: agreementId },
      lock: transaction.LOCK.UPDATE,
      transaction,
    });
    if (!agreement) {
      throw new CostSharingError("Cost-sharing agreement not found", 404, "AGREEMENT_NOT_FOUND");
    }
    if (agreement.agreement_signed) {
      throw new CostSharingError("Agreement is already signed", 409, "ALREADY_SIGNED");
    }

    await agreement.update(
      {
        agreement_signed: true,
        signed_by: actorUserId || null,
        signed_at: new Date(),
        updated_by: actorUserId || null,
      },
      { transaction }
    );

    await transaction.commit();
    return agreement;
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

export async function updateClearance(agreementId, { clearance_status, remarks }, actorUserId) {
  assertEnum(clearance_status, CLEARANCE_STATUSES, "clearance_status");

  const transaction = await sequelize.transaction();
  try {
    const agreement = await CostSharingAgreement.findOne({
      where: { agreement_id: agreementId },
      lock: transaction.LOCK.UPDATE,
      transaction,
    });
    if (!agreement) {
      throw new CostSharingError("Cost-sharing agreement not found", 404, "AGREEMENT_NOT_FOUND");
    }

    if (clearance_status === "APPROVED" && !agreement.agreement_signed) {
      throw new CostSharingError(
        "Agreement must be signed before clearance can be approved",
        422,
        "COST_SHARING_UNSIGNED"
      );
    }

    await agreement.update(
      {
        clearance_status,
        cleared_by: actorUserId || null,
        cleared_at: new Date(),
        updated_by: actorUserId || null,
        remarks: remarks !== undefined ? remarks : agreement.remarks,
      },
      { transaction }
    );

    await transaction.commit();
    return agreement;
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

export async function checkCostSharingClearance(studentId, academicYear, semester, options = {}) {
  // Callers pass the SIS `semesters.academic_year` ("2026-2027") while the
  // agreements table stores the canonical "2026/2027" — normalise before the
  // lookup, otherwise every gate reports COST_SHARING_MISSING.
  const canonicalYear = normalizeAcademicYear(academicYear);
  const normalizedSemester = normalizeSemester(semester);
  if (!normalizedSemester || !canonicalYear) {
    return evaluateClearanceRecord(null, studentId, canonicalYear || academicYear, semester);
  }

  const agreement = await CostSharingAgreement.findOne({
    where: {
      student_id: studentId,
      academic_year: canonicalYear,
      semester: normalizedSemester,
    },
    ...(options.transaction ? { transaction: options.transaction } : {}),
  });

  return evaluateClearanceRecord(agreement, studentId, canonicalYear, normalizedSemester);
}

export async function getStudentCumulativeSummary(studentId) {
  const student = await Student.findOne({
    where: { student_id: studentId },
    attributes: ["student_id", "name"],
  });
  if (!student) {
    throw new CostSharingError("Student not found", 404, "STUDENT_NOT_FOUND");
  }

  const agreements = await CostSharingAgreement.findAll({
    where: { student_id: studentId },
    order: [["academic_year", "ASC"], ["semester", "ASC"]],
  });

  return buildCumulativeSummary(agreements, student);
}
