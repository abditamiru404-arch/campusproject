# Ethiopian Public University Cost-Sharing Module — Implementation Report

Branch: `arena/d66b07db-campusproject`
Scope: frontend module added to the existing SIS, plus two backend corrections required
for the module to work at all (both inside the cost-sharing service).

> Historical snapshot. Current database setup and backend test commands are MySQL-only; use the current [backend guide](../../backend/README.md) for present-day instructions.

Everything below was checked against the running API with demo data seeded by the
local development bootstrap in use at the time of this report. Nothing in this module is mock data: every
figure comes from `/api/cost-sharing/...`.

---

## 1. Existing frontend architecture reviewed

| Concern | What the repository actually uses |
|---|---|
| Framework | React 19 + Vite 7, JSX, no TypeScript |
| Routing | `react-router-dom` 7, single `createBrowserRouter` in `src/App.jsx`, nested per-panel routes (`/admin/Dashboard`, `/registrar/dashboard`, `/student/dashboard`, …), pages lazy-loaded, shared panel shell `Pages/Dashboard.jsx` |
| Guarding | `routes/ProtectedRoute.jsx` + `utils/roles.js` (`normalizeRole`, `roleMatches`, registrar aliases); backend remains the authority |
| API client | one axios instance `src/api/axios.js` (cookie auth + 401 redirect), pages call `api.get/post/...` directly |
| Data loading | `hooks/useAsyncData.js` (loading/error/reload), `hooks/useClientTable.js` (search/sort/paginate) |
| UI system | `index.css` design tokens (`.ui-card`, `.ui-btn`, `.ui-badge`, `.ui-table`, `.ui-kpi`, `.ui-input`, …) plus `ui/common/` — `DataTable`, `States` (Loading/Empty/Error/InlineNotice), `PageHeader`, `FormField`, `TableControls` |
| Notifications | `context/ToastContext.jsx` (`useToast`), `context/ConfirmContext.jsx` (`useConfirm` → shared `ConfirmDialog`) |
| Page shell | `ui/Templates/DashboardChildPageTemplate.jsx` (`title`, `desc`, `width`, `actions`) |
| Navigation | `config/sidebarNavigation.js` — role-specific groups, one source of truth |
| Forms | `react-hook-form` is installed and used in older pages; newer audited pages use controlled state + `FormField`. This module follows the newer pattern — no new library |
| Tests | no browser runner. Tooling is `scripts/audit-routes.mjs`, `scripts/smoke-render.mjs` (esbuild + `react-dom/server`), and `npm run verify` |

## 2. Files created

```
frontend/src/config/costSharing.js                         currency label, enums, manager roles, term→semester map
frontend/src/utils/costSharing.js                          money/total/period/permission/stat/eligibility helpers (pure)
frontend/src/api/costSharing.js                            service layer for /api/cost-sharing
frontend/src/Components/costSharing/CostSharingStatusBadge.jsx
frontend/src/Components/costSharing/CostSharingSummaryCards.jsx
frontend/src/Components/costSharing/CostSharingAgreementTable.jsx
frontend/src/Components/costSharing/CostSharingAgreementForm.jsx
frontend/src/Components/costSharing/CostSharingAgreementDetails.jsx
frontend/src/Components/costSharing/CostSharingClearanceActions.jsx
frontend/src/Components/costSharing/CostSharingEligibilityCard.jsx
frontend/src/Pages/CostSharing/CostSharingDashboard.jsx
frontend/src/Pages/CostSharing/CostSharingAgreementsPage.jsx
frontend/src/Pages/CostSharing/CostSharingAgreementFormPage.jsx
frontend/src/Pages/CostSharing/CostSharingAgreementDetailsPage.jsx
frontend/src/Pages/CostSharing/CostSharingClearancePage.jsx
frontend/src/Pages/CostSharing/CostSharingStudentSummaryPage.jsx
frontend/scripts/test-cost-sharing.mjs                     20 module tests (see §12)
docs/audits/COST_SHARING_MODULE_REPORT.md                   this report
```

## 3. Files modified

```
frontend/src/App.jsx                                 6 lazy pages + route blocks (4 panels)
frontend/src/config/sidebarNavigation.js             "Cost Sharing" groups (admin, registrar, student) + finance builder
frontend/src/utils/roles.js                          FinanceOfficer role, isStudentRole, isFinanceRole, dashboard path
frontend/src/Pages/Student/CourseRegistrationStudent.jsx   eligibility card on the registration page
frontend/vite.config.js                              proxy rewrites Origin so preview/dev browsers pass backend CORS
frontend/package.json                                test / test:cost-sharing scripts, verify includes them
backend/src/services/costSharingService.js           term + academic-year normalisation (see §13)
backend/tests/costSharing.test.js                    3 new backend tests for that normalisation
```

Nothing else was rewritten. `FacultyPanelDashboard.jsx`, the registrar tab dashboard and all
other modules are untouched.

## 4. Pages and components

| Route (per panel) | Page | Purpose |
|---|---|---|
| `CostSharingDashboard` | `CostSharingDashboard` | counts by status/period, students needing completion |
| `CostSharingAgreements` | `CostSharingAgreementsPage` | filters, search, pagination, row actions |
| `CostSharingAgreements/new` | `CostSharingAgreementFormPage` | create |
| `CostSharingAgreements/:agreementId` | `CostSharingAgreementDetailsPage` | details, signing, clearance, eligibility |
| `CostSharingAgreements/:agreementId/edit` | `CostSharingAgreementFormPage` | update (student/period locked) |
| `CostSharingClearance` | `CostSharingClearancePage` | clearance queue + review panel |
| `CostSharingStudents/:studentId/summary` | `CostSharingStudentSummaryPage` | staff view of a student's obligations |
| `CostSharingStudentSummary` (student panel) | same page, self-resolved | student's own summary + history |
| `CostSharingAgreements/:agreementId` (student panel) | details | own agreement |

Components: status badge (signing ≠ clearance), KPI cards, agreement table (shared
`DataTable`, mobile cards), create/edit form with live total, read-only details,
clearance actions, eligibility card. All reuse the existing table/state/badge/dialog
system — no parallel component library.

## 5. Navigation and routing

* Sidebar: **admin** → “Cost Sharing” group (Overview / Agreements / Clearance);
  **registrar** (incl. central and college) → same group; **student** → “Cost Sharing”
  under Services; **finance officer** → dedicated panel.
* Route blocks added to the admin, registrar and student panels in `App.jsx`, plus a new
  `/finance/dashboard` tree guarded by `allowedRole={["FinanceOfficer","Finance","finance_officer"]}`.
  Children are relative, so refresh and deep links work inside every panel; unknown paths
  still fall through to `PageNotFound`.
* All links inside the module are relative to the panel root (`../CostSharingAgreements/...`),
  so the same pages work under `/admin/Dashboard`, `/registrar/dashboard`, `/student/dashboard`
  and `/finance/dashboard` without absolute URLs.

## 6. API services integrated

`src/api/costSharing.js` wraps the real contract (verified against
`backend/src/routes/costSharingRoutes.js` and exercised with curl):

| Function | Endpoint |
|---|---|
| `listAgreements(filters)` | `GET /api/cost-sharing/agreements?academic_year&semester&clearance_status&student_id` |
| `getAgreement(id)` | `GET /api/cost-sharing/agreements/:id` |
| `createAgreement(payload)` | `POST /api/cost-sharing/agreements` |
| `updateAgreement(id, payload)` | `PUT /api/cost-sharing/agreements/:id` |
| `signAgreement(id)` | `PATCH /api/cost-sharing/agreements/:id/sign` |
| `updateClearance(id, {clearance_status, remarks})` | `PATCH /api/cost-sharing/agreements/:id/clearance` |
| `listStudentAgreements(studentId, filters)` | `GET /api/cost-sharing/students/:id/agreements` |
| `getStudentSummary(studentId)` | `GET /api/cost-sharing/students/:id/summary` |
| `getEligibility(studentId, period)` | `GET /api/cost-sharing/students/:id/eligibility?academic_year&semester` |

Uses the shared axios instance (base URL from env, cookie + bearer auth, 401 handling).
Errors surface through the existing `getApiErrorMessage`. No mock responses.

## 7. Authentication and authorisation integration

* No second auth system: session comes from the existing login/`/api/auth/me`, guards are
  `ProtectedRoute` + `normalizeRole`.
* UI capabilities mirror the backend list: `canManageCostSharing` (Admin, Registrar,
  Central/College Registrar, FinanceOfficer, Finance) and `canApproveClearance`.
  A student sees signing only; no approval controls are rendered for students at all.
* Verified server-side behaviour with the seeded accounts (student token):
  `GET /agreements` → 403, `GET /students/STU999/summary` → 403,
  `PATCH …/clearance` → 403, own summary/detail → 200.
* The module never trusts the UI: after every mutation it re-reads the agreement, so a
  failed request cannot leave the page claiming success.

## 8. Registrar / Finance Officer workflows

* **Registrar**: dashboard → create agreement (student picker from
  `GET /api/registrar/students`) → sign → approve clearance or place on hold → student
  summary. All verified end-to-end through the dev proxy.
* **Finance Officer**: identical pages under `/finance/dashboard`. Two backend gaps, see §13.

## 9. Student-facing workflows

* Sidebar → **Cost Sharing** → own summary (self-resolved via `/api/students/me/overview`):
  per-period history grouped by academic year, obligation totals, signing/clearance badges,
  the API's own “not unpaid balances” note, and the eligibility card for the active term.
* Opens an individual agreement (`CostSharingAgreements/:id`) — read-only except for
  **Sign agreement** when the agreement is unsigned (backend allows self-signing).
* Registration page (`CourseRegistrationStudent`) now shows the same eligibility state before
  the section list, with a link back to the record: *Agreement required / not signed /
  clearance pending / on hold / cleared for registration*.

## 10. Registration eligibility interface

`CostSharingEligibilityCard` maps the API's codes to the five requested states and prints the
backend sentence underneath:

| API `code` | UI |
|---|---|
| `COST_SHARING_APPROVED` | Cleared for registration |
| `COST_SHARING_MISSING` | Agreement required |
| `COST_SHARING_UNSIGNED` | Agreement not signed |
| `COST_SHARING_PENDING` | Clearance pending |
| `COST_SHARING_HOLD` | Clearance on hold |
| `COST_SHARING_PERIOD_MISMATCH` | Agreement does not match this semester |
| `INVALID_SEMESTER` | Semester could not be determined |

The active term is resolved from `GET /api/semesters` (`is_active`) and converted with
`toCostSharingPeriod` (`2026-2027` + `Fall` → `2026/2027` + `I`). If the term cannot be
converted (e.g. `Summer`), the UI says so instead of guessing. The frontend cannot override
the gate: `POST /api/enrollments` re-checks clearance server-side and returns
`403 COST_SHARING_*`.

## 11. Responsive and accessibility work

* Tables use `DataTable` → horizontal scroll on desktop, card layout below `md`, sticky
  student column, `<caption>` for screen readers.
* KPI/form layouts collapse from 3/4 columns to one at 360 px; no fixed widths.
* Every input has a visible label plus `aria-invalid` and a linked error message
  (`FormField`), required fields are marked visually and in text.
* Badges always pair icon + text (never colour alone); status regions use `aria-live`,
  errors use `role="alert"`; clear/apply actions are real `<button>`s with text.
* Confirmation dialogs are the shared `ConfirmDialog` (keyboard-dismissable), used for signing,
  approval and hold.

## 12. Tests added and results

`npm run test:cost-sharing` (`frontend/scripts/test-cost-sharing.mjs`) — **20/20 pass**:

* 9 logic checks: money formatting, amount validation (mirrors the API regex), integer-cent
  totals (`0.10 + 0.20 + 1000.00 = 1000.30`), term→period mapping incl. “no guessing” for
  unsupported terms, role capabilities, dashboard derivation, all eligibility codes,
  history grouping, label vocabulary.
* 11 render checks (real providers, server-rendered): table with statuses/amounts, empty,
  loading and error states, details (signing vs clearance separated), create form live total
  with no trusted `total_obligation` field, manual student-ID fallback, edit form locking
  student/period, clearance blocked until signed, approved state exposes no second approval,
  approval controls hidden without permission, eligibility wording for cleared/hold/missing/error,
  KPI cards.

Existing gates after the change: `lint` 0 errors / 32 warnings (unchanged count, none new),
`audit:routes` 93 paths / 83 lazy imports / 84 pages, `smoke` 84/84 pages render, `build` OK.
Backend: `npm test` 32/33 (the one failure is the pre-existing phase-3 legacy/3NF mismatch
documented in the previous commit).

**Not tested:** real browser interactions (no browser engine in this environment) and
backend authorisation via the UI — the 403s in §7 were checked with curl against the API,
not by asserting on hidden buttons.

## 13. Missing backend endpoints and fields (used or needed by this module)

1. **No aggregation endpoint** for the dashboard (`/cost-sharing/dashboard` or `/stats`).
   The dashboard counts rows returned by `GET /agreements`. This is honest but unbounded —
   it needs a server-side summary once data grows.
2. **No pagination / search / sorting** on `GET /agreements`, and no `beneficiary_status` or
   `agreement_signed` query parameters. The page sends the three supported filters to the
   server and applies the rest in the browser.
3. **No student lookup for Finance Officers.** `GET /api/students` is Admin-only,
   `GET /api/registrar/students` is Admin+Registrar. The form therefore falls back to
   manual student-ID entry (validated by the API, `404 STUDENT_NOT_FOUND`). A
   cost-sharing-scoped student search would remove that step.
4. **No agreement delete endpoint** — agreements are an auditable record; the UI offers no
   delete action.
5. **No payment/settlement data**, so no paid amount, balance or debt can be shown (by design).
6. **Finance Officer cannot actually sign in yet.** The backend authorises the role in
   cost-sharing, but `roleRedirectMap` in `backend/src/controllers/authControllers.js` has no
   entry for it (unknown roles fall back to `/student/dashboard` → `/unauthorized`), and the
   seeded `roles` table only has Admin / Registrar / Faculty / Student. The frontend panel,
   sidebar and role vocabulary are ready; this needs a backend line plus a roles row.
7. **Fixed: term vocabulary mismatch.** `checkCostSharingClearance` received
   `semesters.academic_year` (`2026-2027`) and `semesters.term` (`Fall`), which neither
   matched the stored `2026/2027` nor normalised to `I` — every enrollment was rejected with
   `INVALID_SEMESTER`, and `POST /agreements` rejected the SIS's own year format. Fixed in
   `backend/src/services/costSharingService.js`: `normalizeAcademicYear()` accepts either
   separator; `normalizeSemester()` also accepts Fall/Spring/Autumn. Write validation stays
   strict (`validateAcademicYear`). Covered by three new backend tests and verified with curl:
   `…/eligibility?academic_year=2026-2027&semester=Fall` → `{"eligible":true,…}`.

## 14. Remaining university policy decisions

* **Currency label.** The schema stores `DECIMAL(12,2)` with no currency column and the repo
  has no policy statement, so the module prints “ETB” from
  `COST_SHARING_CURRENCY` in `src/config/costSharing.js`. Change it there if ETB is wrong.
* **Who may sign.** The API lets a manager sign on a student's behalf and lets a student sign
  their own agreement. If the university requires student-only signature, the manager button
  in `CostSharingAgreementDetailsPage` must be removed and the API role check tightened.
* **What a Hold means institutionally** (who may place it, required evidence) is currently
  free text in `remarks`; there is no hold-reason taxonomy.
* **Academic year format.** Cost-sharing uses `YYYY/YYYY`; `semesters` uses `YYYY-YYYY`.
  The module converts, but the two vocabularies should eventually be unified in the schema.
* **Whether obligations should later connect to payments.** The module deliberately reports
  obligations only; adding settlement data is a separate backend decision.
