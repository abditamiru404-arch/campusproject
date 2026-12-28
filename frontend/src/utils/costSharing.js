/**
 * Cost-sharing presentation helpers.
 *
 * Pure functions only — no React, no axios, no `import.meta.env` — so they can
 * be unit-tested from Node (see `scripts/test-cost-sharing.mjs`) and reused by
 * pages, the registration-eligibility card and the dashboard.
 *
 * The backend is authoritative for every monetary value and for eligibility.
 * Whatever is computed here is for display: the total shown while typing in the
 * form is re-calculated server-side, and the registration state is always the
 * one the API returned.
 */
import {
  BENEFICIARY_STATUS_OPTIONS,
  CLEARANCE_STATUS_OPTIONS,
  COST_SHARING_CURRENCY,
  COST_SHARING_MANAGER_ROLES,
  SERVICE_TYPE_OPTIONS,
  TERM_TO_COST_SHARING_SEMESTER,
} from "../config/costSharing.js";
import { isStudentRole, normalizeRole, ROLES } from "./roles.js";

const labelFrom = (options, value) =>
  options.find((option) => option.value === value)?.label || "";

/** Amount exactly as the API returned it (string), formatted for display. */
export const formatMoney = (value, { withCurrency = true } = {}) => {
  if (value === null || value === undefined || value === "") return "—";

  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return "—";

  let formatted;
  try {
    formatted = new Intl.NumberFormat(COST_SHARING_CURRENCY.locale, {
      minimumFractionDigits: COST_SHARING_CURRENCY.decimals,
      maximumFractionDigits: COST_SHARING_CURRENCY.decimals,
    }).format(numeric);
  } catch {
    formatted = numeric.toFixed(COST_SHARING_CURRENCY.decimals);
  }

  return withCurrency ? `${formatted} ${COST_SHARING_CURRENCY.code}` : formatted;
};

/** Validates a cost input exactly like the API (`^\d+(\.\d{1,2})?$`). */
export const validateAmountInput = (value) => {
  const raw = String(value ?? "").trim();
  if (raw === "") return { valid: true, value: 0 }; // empty = 0.00, the API default
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) {
    return {
      valid: false,
      message: "Enter a non-negative amount with up to 2 decimal places.",
    };
  }
  return { valid: true, value: raw };
};

/** Integer cents — avoids `0.1 + 0.2` drift in the live total. */
export const toCents = (value) => {
  const raw = String(value ?? "").trim();
  if (raw === "" || !/^\d+(\.\d{1,2})?$/.test(raw)) return 0;
  const [whole, fraction = ""] = raw.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
};

export const centsToAmount = (cents) => {
  const safe = Math.trunc(Number(cents) || 0);
  return `${Math.floor(safe / 100)}.${String(Math.abs(safe % 100)).padStart(2, "0")}`;
};

/**
 * Display-only total obligation: tuition + food + dormitory.
 * Sent nowhere — the API recomputes and ignores any client total.
 */
export const calculateDisplayTotal = ({ tuition_cost, food_cost, dormitory_cost } = {}) =>
  centsToAmount(toCents(tuition_cost) + toCents(food_cost) + toCents(dormitory_cost));

export const beneficiaryStatusLabel = (value) =>
  labelFrom(BENEFICIARY_STATUS_OPTIONS, value) || value || "—";

export const serviceTypeLabel = (value) => labelFrom(SERVICE_TYPE_OPTIONS, value) || value || "—";

export const clearanceStatusLabel = (value) =>
  labelFrom(CLEARANCE_STATUS_OPTIONS, value) || value || "—";

export const semesterLabel = (value) => (value === "II" ? "Semester II" : value === "I" ? "Semester I" : value || "—");

export const signingLabel = (signed) => (signed ? "Signed" : "Unsigned");

/** `2026-2027` or `2026/2027` → `2026/2027` (the canonical API form). */
export const toCostSharingAcademicYear = (academicYear) => {
  const raw = String(academicYear ?? "").trim();
  const match = raw.match(/^(\d{4})[/-](\d{4})$/);
  if (!match) return null;
  const start = Number(match[1]);
  const end = Number(match[2]);
  return end === start + 1 ? `${start}/${end}` : null;
};

/**
 * Maps an `api/semesters` record to the cost-sharing period the API expects.
 *
 * Returns `null` when the term cannot be resolved — the UI then says so instead
 * of guessing a semester (a guess here would silently check the wrong agreement).
 */
export const toCostSharingPeriod = (semester) => {
  if (!semester) return null;
  const academicYear = toCostSharingAcademicYear(semester.academic_year);
  const term = String(semester.term ?? "").trim().toLowerCase();
  const costSharingSemester = TERM_TO_COST_SHARING_SEMESTER[term];
  if (!academicYear || !costSharingSemester) return null;
  return {
    academic_year: academicYear,
    semester: costSharingSemester,
    source: { academic_year: semester.academic_year, term: semester.term },
  };
};

/* ------------------------------- permissions ------------------------------- */

/**
 * Coarse capability checks for *display*. They mirror the backend's role gate so
 * the UI does not offer actions the API will reject — they are not security.
 */
export const canManageCostSharing = (role) =>
  COST_SHARING_MANAGER_ROLES.includes(normalizeRole(role));

export const canApproveClearance = (role) => canManageCostSharing(role);

/** A student may read and sign only their own records (enforced by the API). */
export const canSelfServeCostSharing = (role) => isStudentRole(role);

export const isManagerRole = (role) => canManageCostSharing(role) && normalizeRole(role) !== ROLES.STUDENT;

/* -------------------------------- dashboard -------------------------------- */

/**
 * Dashboard figures.
 *
 * The backend exposes no aggregation endpoint for cost-sharing, so these counts
 * are derived from the agreement rows returned by `GET /agreements` — never
 * invented and never extended with payment data (there is none).
 */
export const deriveAgreementStats = (agreements = []) => {
  const rows = Array.isArray(agreements) ? agreements : [];

  const byPeriod = new Map();
  let signed = 0;
  let approved = 0;
  let pendingClearance = 0;
  let hold = 0;
  let unsigned = 0;
  let totalCents = 0;

  rows.forEach((agreement) => {
    totalCents += toCents(agreement.total_obligation);

    if (agreement.agreement_signed) signed += 1;
    else unsigned += 1;

    if (agreement.clearance_status === "APPROVED") approved += 1;
    if (agreement.clearance_status === "HOLD") hold += 1;
    if (agreement.agreement_signed && agreement.clearance_status === "PENDING") pendingClearance += 1;

    const key = `${agreement.academic_year}|${agreement.semester}`;
    const period = byPeriod.get(key) || {
      academic_year: agreement.academic_year,
      semester: agreement.semester,
      count: 0,
      totalCents: 0,
      approved: 0,
      hold: 0,
      signed: 0,
    };
    period.count += 1;
    period.totalCents += toCents(agreement.total_obligation);
    if (agreement.clearance_status === "APPROVED") period.approved += 1;
    if (agreement.clearance_status === "HOLD") period.hold += 1;
    if (agreement.agreement_signed) period.signed += 1;
    byPeriod.set(key, period);
  });

  const periods = [...byPeriod.values()]
    .map((period) => ({ ...period, total_obligation: centsToAmount(period.totalCents) }))
    .sort((left, right) =>
      `${right.academic_year}${right.semester}`.localeCompare(`${left.academic_year}${left.semester}`),
    );

  return {
    total: rows.length,
    signed,
    unsigned,
    approved,
    hold,
    pendingClearance,
    awaitingSignature: rows.filter((row) => !row.agreement_signed),
    periods,
    totalObligation: centsToAmount(totalCents),
  };
};

/** Eligibility codes → the five registration states the UI shows. */
export const ELIGIBILITY_STATES = {
  COST_SHARING_APPROVED: {
    state: "cleared",
    title: "Cleared for registration",
    tone: "success",
  },
  COST_SHARING_MISSING: {
    state: "agreement_required",
    title: "Agreement required",
    tone: "danger",
  },
  COST_SHARING_UNSIGNED: {
    state: "agreement_not_signed",
    title: "Agreement not signed",
    tone: "warning",
  },
  COST_SHARING_PENDING: {
    state: "clearance_pending",
    title: "Clearance pending",
    tone: "warning",
  },
  COST_SHARING_HOLD: {
    state: "clearance_on_hold",
    title: "Clearance on hold",
    tone: "danger",
  },
  COST_SHARING_PERIOD_MISMATCH: {
    state: "agreement_required",
    title: "Agreement does not match this semester",
    tone: "danger",
  },
  INVALID_SEMESTER: {
    state: "unavailable",
    title: "Semester could not be determined",
    tone: "neutral",
  },
};

export const describeEligibility = (eligibility) => {
  if (!eligibility) return null;
  const known = ELIGIBILITY_STATES[eligibility.code];
  return {
    ...(known || {
      state: eligibility.eligible ? "cleared" : "unknown",
      title: eligibility.eligible ? "Cleared for registration" : "Registration blocked",
      tone: eligibility.eligible ? "success" : "neutral",
    }),
    eligible: Boolean(eligibility.eligible),
    message: eligibility.message || "",
  };
};

/** Groups a student's agreements by academic year for the history table. */
export const groupAgreementsByAcademicYear = (agreements = []) => {
  const groups = new Map();
  (Array.isArray(agreements) ? agreements : []).forEach((agreement) => {
    const key = agreement.academic_year || "—";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(agreement);
  });

  return [...groups.entries()]
    .sort((left, right) => String(right[0]).localeCompare(String(left[0])))
    .map(([academicYear, rows]) => ({
      academicYear,
      rows: [...rows].sort((left, right) => String(right.semester).localeCompare(String(left.semester))),
    }));
};

export default {
  formatMoney,
  validateAmountInput,
  calculateDisplayTotal,
  beneficiaryStatusLabel,
  serviceTypeLabel,
  clearanceStatusLabel,
  semesterLabel,
  signingLabel,
  toCostSharingAcademicYear,
  toCostSharingPeriod,
  canManageCostSharing,
  canApproveClearance,
  isManagerRole,
  canSelfServeCostSharing,
  deriveAgreementStats,
  describeEligibility,
  groupAgreementsByAcademicYear,
};
