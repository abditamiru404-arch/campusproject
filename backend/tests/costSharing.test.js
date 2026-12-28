import test from "node:test";
import assert from "node:assert/strict";
import {
  parseMoneyToCents,
  centsToDecimalString,
  calculateTotalObligation,
  normalizeSemester,
  normalizeAcademicYear,
  validateAcademicYear,
  evaluateClearanceRecord,
  buildCumulativeSummary,
} from "../src/services/costSharingService.js";

test("parseMoneyToCents parses valid decimals and rejects negative/malformed amounts", () => {
  assert.equal(parseMoneyToCents("1250.50", "tuition_cost"), 125050);
  assert.equal(parseMoneyToCents(0, "food_cost"), 0);
  assert.equal(parseMoneyToCents("300", "dormitory_cost"), 30000);
  assert.equal(centsToDecimalString(125050), "1250.50");
  assert.equal(centsToDecimalString(5), "0.05");

  assert.throws(() => parseMoneyToCents("-10", "tuition_cost"), /non-negative/);
  assert.throws(() => parseMoneyToCents("abc", "tuition_cost"), /non-negative/);
  assert.throws(() => parseMoneyToCents("10.123", "tuition_cost"), /2 decimal places/);
  assert.throws(() => parseMoneyToCents(null, "tuition_cost"), /required/);
});

test("calculateTotalObligation avoids floating-point drift", () => {
  const result = calculateTotalObligation("0.10", "0.20", "1000.00");
  assert.deepEqual(result, {
    tuition_cost: "0.10",
    food_cost: "0.20",
    dormitory_cost: "1000.00",
    total_obligation: "1000.30",
  });
});

test("normalizeSemester maps common formats to I or II", () => {
  assert.equal(normalizeSemester("I"), "I");
  assert.equal(normalizeSemester("II"), "II");
  assert.equal(normalizeSemester("1"), "I");
  assert.equal(normalizeSemester("2"), "II");
  assert.equal(normalizeSemester("Semester I"), "I");
  assert.equal(normalizeSemester("semester ii"), "II");
  assert.equal(normalizeSemester("First"), "I");
  assert.equal(normalizeSemester("Second"), "II");
  assert.equal(normalizeSemester("III"), null);
  // The SIS `semesters.term` vocabulary (see the enrollment gate) must map too.
  assert.equal(normalizeSemester("Fall"), "I");
  assert.equal(normalizeSemester("fall"), "I");
  assert.equal(normalizeSemester("Spring"), "II");
  assert.equal(normalizeSemester("Summer"), null);
});

test("normalizeAcademicYear accepts both separators used across the SIS", () => {
  assert.equal(normalizeAcademicYear("2026/2027"), "2026/2027");
  assert.equal(normalizeAcademicYear("2026-2027"), "2026/2027");
  assert.equal(normalizeAcademicYear(" 2026 - 2027 "), "2026/2027");
  assert.equal(normalizeAcademicYear("2026/2028"), null);
  assert.equal(normalizeAcademicYear("20262027"), null);
  assert.equal(normalizeAcademicYear(null), null);
});

test("clearance evaluation matches SIS term vocabulary against canonical agreements", () => {
  const agreement = {
    agreement_id: "CS-2026-001",
    student_id: "HU/001/26",
    academic_year: "2026/2027",
    semester: "I",
    agreement_signed: true,
    clearance_status: "APPROVED",
    total_obligation: "2500.00",
  };

  // Enrollment gate passes `semesters.academic_year` + `semesters.term`.
  const fromSisTerm = evaluateClearanceRecord(agreement, "HU/001/26", "2026-2027", "Fall");
  assert.equal(fromSisTerm.eligible, true);
  assert.equal(fromSisTerm.academic_year, "2026/2027");
  assert.equal(fromSisTerm.semester, "I");

  // Spring is the second semester of the same academic year.
  const wrongSemester = evaluateClearanceRecord(agreement, "HU/001/26", "2026-2027", "Spring");
  assert.equal(wrongSemester.eligible, false);
  assert.equal(wrongSemester.code, "COST_SHARING_PERIOD_MISMATCH");
});

test("validateAcademicYear enforces YYYY/YYYY consecutive years", () => {
  assert.equal(validateAcademicYear("2026/2027"), "2026/2027");
  assert.throws(() => validateAcademicYear("2026-2027"), /YYYY\/YYYY/);
  assert.throws(() => validateAcademicYear("2026/2028"), /one year/);
  assert.throws(() => validateAcademicYear(""), /required/);
});

test("evaluateClearanceRecord enforces missing, mismatch, unsigned, HOLD, PENDING, and APPROVED states", () => {
  const missing = evaluateClearanceRecord(null, "HU/001/26", "2026/2027", "I");
  assert.equal(missing.eligible, false);
  assert.equal(missing.code, "COST_SHARING_MISSING");

  const mismatch = evaluateClearanceRecord(
    {
      agreement_id: "CS-2026-001",
      student_id: "HU/002/26",
      academic_year: "2026/2027",
      semester: "I",
      agreement_signed: true,
      clearance_status: "APPROVED",
    },
    "HU/001/26",
    "2026/2027",
    "I"
  );
  assert.equal(mismatch.eligible, false);
  assert.equal(mismatch.code, "COST_SHARING_PERIOD_MISMATCH");

  const unsigned = evaluateClearanceRecord(
    {
      agreement_id: "CS-2026-001",
      student_id: "HU/001/26",
      academic_year: "2026/2027",
      semester: "I",
      agreement_signed: false,
      clearance_status: "PENDING",
    },
    "HU/001/26",
    "2026/2027",
    "I"
  );
  assert.equal(unsigned.eligible, false);
  assert.equal(unsigned.code, "COST_SHARING_UNSIGNED");

  const hold = evaluateClearanceRecord(
    {
      agreement_id: "CS-2026-001",
      student_id: "HU/001/26",
      academic_year: "2026/2027",
      semester: "I",
      agreement_signed: true,
      clearance_status: "HOLD",
    },
    "HU/001/26",
    "2026/2027",
    "I"
  );
  assert.equal(hold.eligible, false);
  assert.equal(hold.code, "COST_SHARING_HOLD");

  const pending = evaluateClearanceRecord(
    {
      agreement_id: "CS-2026-001",
      student_id: "HU/001/26",
      academic_year: "2026/2027",
      semester: "I",
      agreement_signed: true,
      clearance_status: "PENDING",
    },
    "HU/001/26",
    "2026/2027",
    "I"
  );
  assert.equal(pending.eligible, false);
  assert.equal(pending.code, "COST_SHARING_PENDING");

  const approved = evaluateClearanceRecord(
    {
      agreement_id: "CS-2026-001",
      student_id: "HU/001/26",
      academic_year: "2026/2027",
      semester: "I",
      agreement_signed: true,
      clearance_status: "APPROVED",
      total_obligation: "2500.00",
    },
    "HU/001/26",
    "2026/2027",
    "I"
  );
  assert.equal(approved.eligible, true);
  assert.equal(approved.code, "COST_SHARING_APPROVED");
});

test("buildCumulativeSummary aggregates across academic years without claiming unpaid balance", () => {
  const summary = buildCumulativeSummary(
    [
      {
        agreement_id: "CS-2025-A",
        student_id: "HU/001/25",
        academic_year: "2025/2026",
        semester: "I",
        beneficiary_status: "REGULAR_COST_SHARING",
        food_service_type: "IN_KIND",
        dormitory_service_type: "IN_KIND",
        tuition_cost: "1500.00",
        food_cost: "800.00",
        dormitory_cost: "300.00",
        agreement_signed: true,
        clearance_status: "APPROVED",
      },
      {
        agreement_id: "CS-2026-B",
        student_id: "HU/001/25",
        academic_year: "2026/2027",
        semester: "I",
        beneficiary_status: "REGULAR_COST_SHARING",
        food_service_type: "IN_CASH",
        dormitory_service_type: "NONE",
        tuition_cost: "1500.00",
        food_cost: "900.25",
        dormitory_cost: "0.00",
        agreement_signed: false,
        clearance_status: "PENDING",
      },
    ],
    { student_id: "HU/001/25", name: "Abebe Bikila" }
  );

  assert.equal(summary.student_id, "HU/001/25");
  assert.equal(summary.student_name, "Abebe Bikila");
  assert.equal(summary.agreement_count, 2);
  assert.deepEqual(summary.academic_years_covered, ["2025/2026", "2026/2027"]);
  assert.equal(summary.signed_agreements, 1);
  assert.equal(summary.approved_agreements, 1);
  assert.equal(summary.pending_agreements, 1);
  assert.equal(summary.hold_agreements, 0);
  assert.equal(summary.tuition_obligation_total, "3000.00");
  assert.equal(summary.food_obligation_total, "1700.25");
  assert.equal(summary.dormitory_obligation_total, "300.00");
  assert.equal(summary.total_obligation, "5000.25");
  assert.match(summary.note, /not unpaid balances/i);
});
