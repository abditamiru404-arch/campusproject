/**
 * Cost-sharing module tests.
 *
 * The SIS frontend has no browser test runner — the existing tooling is two
 * Node scripts (`audit-routes.mjs`, `smoke-render.mjs`) plus `node:test` for the
 * backend. This file follows that convention rather than adding a test framework:
 *
 *   1. logic tests   — the pure helpers in `src/utils/costSharing.js`
 *                      (money, totals, period mapping, permissions, stats,
 *                      eligibility mapping);
 *   2. render tests  — the module components, server-rendered through the real
 *                      providers (Toast / Confirm / Router) with sample props,
 *                      asserting what a user would actually read.
 *
 * What this does NOT prove: backend authorisation. Role-based hiding is asserted
 * only as a UI behaviour; the API enforces the real rules.
 *
 * Usage: npm run test:cost-sharing
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/* ============================== 1. logic tests ============================== */

const logic = [];
const test = (name, fn) => logic.push({ name, fn });

const money = await import("../src/utils/costSharing.js");
const roles = await import("../src/utils/roles.js");

test("formatMoney renders the API value verbatim with a configurable label", () => {
  assert.equal(money.formatMoney("1200.5"), "1,200.50 ETB");
  assert.equal(money.formatMoney("0"), "0.00 ETB");
  assert.equal(money.formatMoney("1650.75", { withCurrency: false }), "1,650.75");
  assert.equal(money.formatMoney(null), "—");
  assert.equal(money.formatMoney("not-a-number"), "—");
});

test("amount validation mirrors the API contract", () => {
  assert.equal(money.validateAmountInput("").valid, true); // empty ⇒ 0.00
  assert.equal(money.validateAmountInput("0").valid, true);
  assert.equal(money.validateAmountInput("1250.50").valid, true);
  assert.equal(money.validateAmountInput("-5").valid, false);
  assert.equal(money.validateAmountInput("10.123").valid, false);
  assert.equal(money.validateAmountInput("1e3").valid, false);
  assert.match(money.validateAmountInput("abc").message, /2 decimal places/);
});

test("display total adds in integer cents (no float drift)", () => {
  assert.equal(
    money.calculateDisplayTotal({ tuition_cost: "0.10", food_cost: "0.20", dormitory_cost: "1000.00" }),
    "1000.30",
  );
  assert.equal(money.calculateDisplayTotal({}), "0.00");
  assert.equal(
    money.calculateDisplayTotal({ tuition_cost: "1200.50", food_cost: "300", dormitory_cost: "150.25" }),
    "1650.75",
  );
});

const periodOf = (semester) => {
  const period = money.toCostSharingPeriod(semester);
  return period ? `${period.academic_year} ${period.semester}` : null;
};

test("SIS term → cost-sharing period mapping, with no guessing", () => {
  assert.equal(periodOf({ academic_year: "2026-2027", term: "Fall" }), "2026/2027 I");
  assert.equal(periodOf({ academic_year: "2026-2027", term: "Spring" }), "2026/2027 II");
  assert.equal(periodOf({ academic_year: "2026/2027", term: "fall" }), "2026/2027 I");
  assert.equal(periodOf({ academic_year: "2026-2027", term: "Summer" }), null);
  // An unsupported term must not be coerced into Semester I.
  assert.equal(money.toCostSharingPeriod({ academic_year: "2026-2027", term: "Summer" }), null);
  assert.equal(money.toCostSharingPeriod({ academic_year: "2026-2028", term: "Fall" }), null);
  assert.equal(money.toCostSharingPeriod(null), null);
  assert.equal(money.toCostSharingAcademicYear("2026-2027"), "2026/2027");
  assert.equal(money.toCostSharingAcademicYear("2026/2028"), null);
});

test("role capabilities match the API's manager list", () => {
  ["Admin", "Registrar", "central_registrar", "CollegeRegistrar", "FinanceOfficer", "finance"].forEach(
    (role) => assert.equal(money.canManageCostSharing(role), true, `${role} should manage`),
  );
  ["Student", "Faculty", "department_head", ""].forEach((role) =>
    assert.equal(money.canManageCostSharing(role), false, `${role} should not manage`),
  );
  assert.equal(money.canApproveClearance("Student"), false);
  assert.equal(money.canSelfServeCostSharing("Student"), true);
  assert.equal(roles.normalizeRole("FinanceOfficer"), "finance_officer");
  assert.equal(roles.getDashboardPath("Finance"), "/finance/dashboard");
});

test("dashboard statistics are counted from the returned records", () => {
  const rows = [
    { agreement_id: "A", student_id: "S1", academic_year: "2026/2027", semester: "I", total_obligation: "100.00", agreement_signed: true, clearance_status: "APPROVED" },
    { agreement_id: "B", student_id: "S2", academic_year: "2026/2027", semester: "I", total_obligation: "50.50", agreement_signed: true, clearance_status: "PENDING" },
    { agreement_id: "C", student_id: "S3", academic_year: "2025/2026", semester: "II", total_obligation: "25.25", agreement_signed: false, clearance_status: "PENDING" },
    { agreement_id: "D", student_id: "S4", academic_year: "2025/2026", semester: "II", total_obligation: "10.00", agreement_signed: true, clearance_status: "HOLD" },
  ];
  const stats = money.deriveAgreementStats(rows);

  assert.equal(stats.total, 4);
  assert.equal(stats.signed, 3);
  assert.equal(stats.unsigned, 1);
  assert.equal(stats.approved, 1);
  assert.equal(stats.hold, 1);
  assert.equal(stats.pendingClearance, 1); // signed + PENDING only
  assert.equal(stats.awaitingSignature.length, 1);
  assert.equal(stats.awaitingSignature[0].agreement_id, "C");
  assert.equal(stats.totalObligation, "185.75");
  assert.equal(stats.periods.length, 2);
  assert.equal(stats.periods[0].academic_year, "2026/2027"); // newest first
  assert.equal(stats.periods[0].total_obligation, "150.50");

  const empty = money.deriveAgreementStats([]);
  assert.equal(empty.total, 0);
  assert.equal(empty.totalObligation, "0.00");
  assert.deepEqual(empty.periods, []);
});

test("every documented eligibility code maps to one of the five UI states", () => {
  const cases = {
    COST_SHARING_APPROVED: "cleared",
    COST_SHARING_MISSING: "agreement_required",
    COST_SHARING_UNSIGNED: "agreement_not_signed",
    COST_SHARING_PENDING: "clearance_pending",
    COST_SHARING_HOLD: "clearance_on_hold",
    COST_SHARING_PERIOD_MISMATCH: "agreement_required",
    INVALID_SEMESTER: "unavailable",
  };
  Object.entries(cases).forEach(([code, state]) => {
    const described = money.describeEligibility({ code, eligible: false, message: "backend message" });
    assert.equal(described.state, state, code);
    assert.equal(described.message, "backend message"); // backend wording is kept
  });

  assert.equal(money.describeEligibility({ eligible: true, code: "COST_SHARING_APPROVED" }).eligible, true);
  // Unknown code must not be reported as cleared.
  assert.equal(money.describeEligibility({ eligible: false, code: "SOMETHING_NEW" }).tone, "neutral");
});

test("agreement history groups by academic year, newest first", () => {
  const groups = money.groupAgreementsByAcademicYear([
    { agreement_id: "1", academic_year: "2025/2026", semester: "I" },
    { agreement_id: "2", academic_year: "2026/2027", semester: "I" },
    { agreement_id: "3", academic_year: "2026/2027", semester: "II" },
  ]);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].academicYear, "2026/2027");
  assert.deepEqual(groups[0].rows.map((row) => row.semester), ["II", "I"]);
});

test("enum labels use the module vocabulary, not raw codes", () => {
  assert.equal(money.beneficiaryStatusLabel("REGULAR_COST_SHARING"), "Regular Cost-Sharing");
  assert.equal(money.beneficiaryStatusLabel("SELF_SPONSORED_EXTENSION"), "Self-Sponsored / Extension");
  assert.equal(money.serviceTypeLabel("IN_KIND"), "In-Kind");
  assert.equal(money.serviceTypeLabel("NONE"), "None");
  assert.equal(money.clearanceStatusLabel("HOLD"), "Hold");
  assert.equal(money.semesterLabel("II"), "Semester II");
  assert.equal(money.signingLabel(false), "Unsigned");
});

let logicFailures = 0;
for (const { name, fn } of logic) {
  try {
    await fn();
    console.log(`  ok   ${name}`);
  } catch (error) {
    logicFailures += 1;
    console.log(`  FAIL ${name}\n       ${error.message.split("\n")[0]}`);
  }
}

/* ============================= 2. render tests ============================= */

const SRC = (name) => join(root, "src", name).replace(/\\/g, "/");
const workdir = mkdtempSync(join(root, "node_modules", ".cs-test-"));
const entryPath = join(workdir, "entry.jsx");

const ENTRY = `
import React from "react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { ToastProvider } from "${SRC("context/ToastContext.jsx")}";
import { ConfirmProvider } from "${SRC("context/ConfirmContext.jsx")}";

import CostSharingAgreementTable from "${SRC("Components/costSharing/CostSharingAgreementTable.jsx")}";
import CostSharingAgreementDetails from "${SRC("Components/costSharing/CostSharingAgreementDetails.jsx")}";
import CostSharingAgreementForm from "${SRC("Components/costSharing/CostSharingAgreementForm.jsx")}";
import CostSharingClearanceActions from "${SRC("Components/costSharing/CostSharingClearanceActions.jsx")}";
import CostSharingEligibilityCard from "${SRC("Components/costSharing/CostSharingEligibilityCard.jsx")}";
import CostSharingSummaryCards from "${SRC("Components/costSharing/CostSharingSummaryCards.jsx")}";

const wrap = (children) => (
  <MemoryRouter>
    <ToastProvider>
      <ConfirmProvider>{children}</ConfirmProvider>
    </ToastProvider>
  </MemoryRouter>
);

const agreement = {
  id: 1,
  agreement_id: "CS-2026-87BBA0",
  student_id: "STU001",
  academic_year: "2026/2027",
  semester: "I",
  beneficiary_status: "REGULAR_COST_SHARING",
  food_service_type: "IN_KIND",
  dormitory_service_type: "IN_CASH",
  tuition_cost: "1200.50",
  food_cost: "300.00",
  dormitory_cost: "150.25",
  total_obligation: "1650.75",
  agreement_signed: false,
  clearance_status: "PENDING",
  remarks: "Awaiting finance confirmation",
  createdAt: "2026-01-05T09:00:00.000Z",
  updatedAt: "2026-01-06T10:30:00.000Z",
  student: { student_id: "STU001", name: "Sample Student", department_id: "DEP001" },
};

const signedAgreement = { ...agreement, agreement_signed: true, clearance_status: "APPROVED", signed_by: 1 };

const students = [
  { student_id: "STU001", name: "Sample Student", department_id: "DEP001" },
  { student_id: "STU002", name: "Second Student", department_id: "DEP002" },
];

globalThis.__CS_RENDER__ = {
  table: renderToString(
    wrap(
      <CostSharingAgreementTable
        agreements={[agreement, signedAgreement]}
        renderActions={() => <a href="#view">View</a>}
      />,
    ),
  ),
  tableEmpty: renderToString(
    wrap(<CostSharingAgreementTable agreements={[]} emptyTitle="No cost-sharing agreements found" />),
  ),
  tableLoading: renderToString(wrap(<CostSharingAgreementTable agreements={[]} loading />)),
  tableError: renderToString(wrap(<CostSharingAgreementTable agreements={[]} error="Server unreachable" />)),
  details: renderToString(wrap(<CostSharingAgreementDetails agreement={agreement} actions={<a href="#edit">Edit</a>} />)),
  form: renderToString(
    wrap(
      <CostSharingAgreementForm
        mode="create"
        initialValues={{ tuition_cost: "1200.50", food_cost: "300.00", dormitory_cost: "150.25" }}
        students={students}
        academicYearSuggestions={["2026/2027"]}
        onSubmit={() => {}}
        onCancel={() => {}}
      />,
    ),
  ),
  formManualStudent: renderToString(
    wrap(
      <CostSharingAgreementForm
        mode="create"
        students={[]}
        studentsUnavailable
        onSubmit={() => {}}
        onCancel={() => {}}
      />,
    ),
  ),
  formEdit: renderToString(
    wrap(
      <CostSharingAgreementForm
        mode="edit"
        initialValues={{ ...agreement }}
        students={students}
        onSubmit={() => {}}
        onCancel={() => {}}
      />,
    ),
  ),
  clearanceUnsigned: renderToString(
    wrap(<CostSharingClearanceActions agreement={agreement} canApprove onUpdate={() => {}} />),
  ),
  clearanceSigned: renderToString(
    wrap(
      <CostSharingClearanceActions
        agreement={{ ...agreement, agreement_signed: true, clearance_status: "PENDING" }}
        canApprove
        onUpdate={() => {}}
      />,
    ),
  ),
  clearanceApproved: renderToString(
    wrap(<CostSharingClearanceActions agreement={signedAgreement} canApprove onUpdate={() => {}} />),
  ),
  clearanceNoPermission: renderToString(
    wrap(<CostSharingClearanceActions agreement={agreement} canApprove={false} onUpdate={() => {}} />),
  ),
  eligibilityCleared: renderToString(
    wrap(
      <CostSharingEligibilityCard
        eligibility={{
          eligible: true,
          code: "COST_SHARING_APPROVED",
          message: "Cost-sharing clearance approved for 2026/2027 Semester I.",
          academic_year: "2026/2027",
          semester: "I",
        }}
      />,
    ),
  ),
  eligibilityHold: renderToString(
    wrap(
      <CostSharingEligibilityCard
        eligibility={{
          eligible: false,
          code: "COST_SHARING_HOLD",
          message: "Cost-sharing clearance for 2026/2027 Semester I is on HOLD.",
          academic_year: "2026/2027",
          semester: "I",
        }}
      />,
    ),
  ),
  eligibilityMissing: renderToString(
    wrap(
      <CostSharingEligibilityCard
        eligibility={{ eligible: false, code: "COST_SHARING_MISSING", message: "No cost-sharing agreement found." }}
      />,
    ),
  ),
  eligibilityError: renderToString(
    wrap(<CostSharingEligibilityCard error="Cannot reach the server." onRetry={() => {}} />),
  ),
  cards: renderToString(
    wrap(<CostSharingSummaryCards items={[{ label: "Total agreements", value: 4, hint: "All periods" }]} />),
  ),
};
`;

writeFileSync(entryPath, ENTRY);

const outfile = join(workdir, "bundle.mjs");
await build({
  entryPoints: [entryPath],
  outfile,
  bundle: true,
  format: "esm",
  platform: "node",
  jsx: "automatic",
  absWorkingDir: root,
  loader: { ".css": "empty" },
  define: {
    "import.meta.env.VITE_API_BASE_URL": '""',
    "import.meta.env.MODE": '"test"',
    "import.meta.env.PROD": "false",
    "import.meta.env.DEV": "true",
  },
  external: ["react", "react-dom", "react-dom/server", "react-router-dom", "axios", "lucide-react"],
  logLevel: "error",
});

globalThis.window = globalThis.window || {
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  location: { pathname: "/", origin: "http://localhost" },
  addEventListener() {},
  removeEventListener() {},
};

await import(outfile);
const rendered = globalThis.__CS_RENDER__;


const renderTests = [
  ["table shows student, period, amounts and both statuses", () => {
    assert.match(rendered.table, /Sample Student/);
    assert.match(rendered.table, /STU001/);
    assert.match(rendered.table, /2026\/2027/);
    assert.match(rendered.table, /1,650\.75 ETB/);
    assert.match(rendered.table, /Signed/);
    assert.match(rendered.table, /Unsigned/);
    assert.match(rendered.table, /Approved/);
    assert.match(rendered.table, /Pending/);
  }],
  ["table renders its empty state instead of a bare table", () => {
    assert.match(rendered.tableEmpty, /No cost-sharing agreements found/);
  }],
  ["table renders loading and error states", () => {
    assert.match(rendered.tableLoading, /Loading records/);
    assert.match(rendered.tableError, /Server unreachable/);
  }],
  ["details page separates signing from clearance and shows audit fields", () => {
    assert.match(rendered.details, /CS-2026-87BBA0/);
    assert.match(rendered.details, /Agreement signed/);
    assert.match(rendered.details, /Clearance status/);
    assert.match(rendered.details, /Awaiting finance confirmation/);
    assert.match(rendered.details, /In-Kind/);
    assert.match(rendered.details, /In-Cash/);
    assert.match(rendered.details, /no paid amount or balance/i);
  }],
  ["create form shows the live total and the student picker", () => {
    assert.match(rendered.form, /Total obligation/);
    assert.match(rendered.form, /1,650\.75 ETB/);
    assert.match(rendered.form, /Sample Student/);
    assert.match(rendered.form, /Save agreement/);
    assert.match(rendered.form, /recalculates the total/);
    // The client never sends a total of its own — no hidden trusted field.
    assert.doesNotMatch(rendered.form, /name="total_obligation"/);
  }],
  ["form falls back to manual student entry when the directory is unavailable", () => {
    assert.match(rendered.formManualStudent, /Student ID/);
    assert.match(rendered.formManualStudent, /student directory is not available to your role/);
    // No empty dropdown that would look like "no students exist".
    assert.doesNotMatch(rendered.formManualStudent, /No matching student/);
  }],
  ["edit form locks the student and academic period", () => {
    assert.match(rendered.formEdit, /Update agreement/);
    assert.match(rendered.formEdit, /cannot be changed after creation/);
    assert.match(rendered.formEdit, /readOnly/); // academic year input is read-only
  }],
  ["clearance actions block approval until the agreement is signed", () => {
    assert.match(rendered.clearanceUnsigned, /must be signed before clearance can be approved/);
    assert.match(rendered.clearanceUnsigned, /disabled/);
    assert.match(rendered.clearanceSigned, /Approve clearance/);
    assert.doesNotMatch(rendered.clearanceSigned, /must be signed before clearance can be approved/);
    // An already-approved agreement exposes no second approval action.
    assert.match(rendered.clearanceApproved, /Clearance approved/);
    assert.doesNotMatch(rendered.clearanceApproved, />Approve clearance</);
  }],
  ["clearance actions are hidden from roles without permission", () => {
    assert.match(rendered.clearanceNoPermission, /require a Registrar, Admin or Finance Officer/);
    assert.doesNotMatch(rendered.clearanceNoPermission, /Approve clearance/);
  }],
  ["eligibility card reflects the backend state and wording", () => {
    assert.match(rendered.eligibilityCleared, /Cleared for registration/);
    assert.match(rendered.eligibilityCleared, /Cost-sharing clearance approved for 2026\/2027 Semester I\./);
    assert.match(rendered.eligibilityHold, /Clearance on hold/);
    assert.match(rendered.eligibilityHold, /is on HOLD/);
    assert.match(rendered.eligibilityMissing, /Agreement required/);
    assert.match(rendered.eligibilityError, /could not be checked/);
    assert.match(rendered.eligibilityError, /Try again/);
  }],
  ["summary cards render label, value and provenance hint", () => {
    assert.match(rendered.cards, /Total agreements/);
    assert.match(rendered.cards, />4</);
    assert.match(rendered.cards, /All periods/);
  }],
];

let renderFailures = 0;
for (const [name, fn] of renderTests) {
  try {
    fn();
    console.log(`  ok   ${name}`);
  } catch (error) {
    renderFailures += 1;
    console.log(`  FAIL ${name}\n       ${error.message.split("\n")[0]}`);
  }
}

rmSync(workdir, { recursive: true, force: true });

const total = logic.length + renderTests.length;
const failures = logicFailures + renderFailures;

console.log(
  `\n${total - failures}/${total} cost-sharing checks passed ` +
    `(${logic.length} logic, ${renderTests.length} render).`,
);

if (failures > 0) {
  console.error(`\n${failures} check(s) failed.`);
  process.exit(1);
}
