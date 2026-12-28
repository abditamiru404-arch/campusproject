/**
 * Cost-sharing module configuration.
 *
 * Everything an institution is likely to change lives here so no page or
 * component hard-codes it. Values mirror the backend contract in
 * `backend/src/model/CostSharingAgreement.js` — the enum strings must match it
 * exactly, they are what the API validates against.
 */

/**
 * Currency used to label obligation amounts.
 *
 * The repository has **no** confirmed currency policy and the backend stores
 * plain `DECIMAL(12,2)` values with no currency column, so this is a display
 * label only — it is deliberately configurable rather than asserted as official.
 * Amounts are never converted or rounded here.
 */
export const COST_SHARING_CURRENCY = {
  code: "ETB",
  locale: "en-ET",
  decimals: 2,
};

/** Roles the backend accepts as agreement managers (`MANAGER_ROLES` in the API). */
export const COST_SHARING_MANAGER_ROLES = [
  "admin",
  "registrar",
  "central_registrar",
  "college_registrar",
  "finance_officer",
  "finance",
];

export const BENEFICIARY_STATUS_OPTIONS = [
  { value: "REGULAR_COST_SHARING", label: "Regular Cost-Sharing" },
  { value: "SELF_SPONSORED_EXTENSION", label: "Self-Sponsored / Extension" },
  { value: "SCHOLARSHIP", label: "Scholarship" },
];

export const SERVICE_TYPE_OPTIONS = [
  { value: "IN_KIND", label: "In-Kind" },
  { value: "IN_CASH", label: "In-Cash" },
  { value: "NONE", label: "None" },
];

export const COST_SHARING_SEMESTER_OPTIONS = [
  { value: "I", label: "Semester I" },
  { value: "II", label: "Semester II" },
];

export const CLEARANCE_STATUS_OPTIONS = [
  { value: "PENDING", label: "Pending" },
  { value: "APPROVED", label: "Approved" },
  { value: "HOLD", label: "Hold" },
];

/** Signing status is not a backend enum — it is the `agreement_signed` boolean. */
export const SIGNING_STATUS_OPTIONS = [
  { value: "SIGNED", label: "Signed" },
  { value: "UNSIGNED", label: "Unsigned" },
];

/**
 * SIS term → cost-sharing semester.
 *
 * `semesters.term` stores names (Fall / Spring) while the cost-sharing tables
 * store `I` / `II`. The backend performs the same mapping in
 * `normalizeSemester`; keep the two in sync.
 */
export const TERM_TO_COST_SHARING_SEMESTER = {
  fall: "I",
  autumn: "I",
  first: "I",
  i: "I",
  spring: "II",
  second: "II",
  ii: "II",
};

/** Academic year used when the SIS term cannot be resolved. */
export const ACADEMIC_YEAR_PATTERN = /^\d{4}\/\d{4}$/;

export default {
  COST_SHARING_CURRENCY,
  COST_SHARING_MANAGER_ROLES,
  BENEFICIARY_STATUS_OPTIONS,
  SERVICE_TYPE_OPTIONS,
  COST_SHARING_SEMESTER_OPTIONS,
  CLEARANCE_STATUS_OPTIONS,
  SIGNING_STATUS_OPTIONS,
  TERM_TO_COST_SHARING_SEMESTER,
  ACADEMIC_YEAR_PATTERN,
};
