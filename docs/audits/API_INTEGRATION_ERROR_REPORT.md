# SIS Integration Audit and User-Friendly Error Handling — Final Report

**Repository:** `yihune908-bit/campusproject`
**Branch:** `arena/d66b07db-campusproject`
**Date:** 2026-12-28
**Scope:** improve the existing Ethiopian public university SIS frontend↔backend integration and error handling. No rewrite, no new dependencies, no business-rule changes.

> Historical snapshot. Current database setup and backend test commands are MySQL-only; use the current [backend guide](../../backend/README.md) for present-day instructions.

---

## 1. Architecture reviewed

| Layer | What exists | Reviewed |
|---|---|---|
| Frontend shell | React 19 + Vite, `src/App.jsx` mounts `ConfirmProvider` → `ToastProvider` → routes; 84 page modules, 93 route paths, 83 of them lazy | yes |
| Routing / guards | `src/routes/ProtectedRoute.jsx` verifies the session against `/api/auth/me` on every protected path and compares the **server** role with the required role | yes |
| HTTP client | `src/api/axios.js` — one axios instance, `withCredentials` (httpOnly cookie `token`), 30 s timeout, base URL from `VITE_API_BASE_URL` (empty ⇒ same origin, proxied by Vite in dev) | yes |
| Error mapper | `src/utils/apiError.js` — one `getApiErrorMessage()` used by pages | yes |
| Shared UI state | `src/hooks/useAsyncData.js` (loading / error / reload), `src/ui/common/States.jsx` (Loading / Empty / Error), `context/ToastContext.jsx`, `context/ConfirmContext.jsx` | yes |
| Backend app | Express 5, `backend/app.js`: helmet → compression → morgan → CORS allowlist → `express.json` → cookie-parser → responseTimeLogger → request id → error-body sanitiser → 39 mounted routers → 404 → terminal error handler | yes |
| Backend auth | `src/middleware/authMiddleware.js` (cookie **or** `Bearer`), `scopeMiddleware.js` (college / department / instructor / term scope), `authorizeRoles()` | yes |
| Backend data | Sequelize; two model trees (`src/models` 3NF and legacy `src/model`) both in use; local database setup has since changed | yes |
| Backend validation | `src/middleware/validate.js` (Zod: `validateBody/Query/Params`) used by cost-sharing, departments, semesters and others; many older controllers validate inline | yes |

Measurement tooling added during the audit:

* `frontend/scripts/audit-api.mjs` — parses every `api.<verb>("…")` call in `src/**`, every `app.use("/prefix", …, router)` mount and every `router.<verb>` in `backend/src/routes/*.js`, then matches them.
  Result: **154 frontend calls against 247 backend routes across 39 mounted routers — 0 unresolved calls / 0 unknown methods** (124 backend routes have no frontend caller — see §14).

## 2. Modules audited

| Module | Depth |
|---|---|
| Auth (login, register, logout, `/auth/me`, password change) | full — code, contract and live HTTP |
| Cost-sharing (admin dashboard, list, form, details, clearance, student summary) | full — contract, live requests, module tests |
| Students (admin CRUD, student self-service overview / profile / course audit) | full for the pages that call them; legacy `src/model` controller read |
| Departments / colleges / faculties | full (pages + routes + validation + error paths) |
| Users, registrars, sections, subjects, semesters | full for list/create/toggle flows and their error paths |
| Registration / enrollment / academic history | partial — frontend error handling updated, backend transaction paths skimmed |
| Attendance / marks / exam marks / session planning / hall ticket | partial — frontend error handling fixed where failures were silent, backend controllers skimmed |
| Notifications, feedback, learning materials, reports, audit logs, settings | partial — shared client/mapper behaviour applies, individual flows not exercised end-to-end |
| Fee / fee-status module | route-level only: **it has no frontend caller at all** |

## 3. Integration issues found and fixed

**a) The frontend silently rendered `undefined` for most failures (systemic).**
50 raw reads of `error.response?.data?.message` across 24 files. That expression is `undefined` for every response without a `message` key — HTML pages from the dev proxy, bare arrays, 204s, timeouts — so pages showed blank alerts or the literal fallback. All 50 reads now go through `getApiErrorMessage()`; 61 files use the single mapper and **no page reads `response.data.message` directly any more**.

**b) ~180 backend handlers could return driver text to the browser.**
`backend/src/controllers` contains **212 `res.status(500)` handlers; 99 of them put `error.message` (or the error object) straight into the JSON body** (heaviest: `timetableController` 10/10, `feedbackController` 8/8, `sessionPlanningController` 8/9, `feeStatusController` 7/7, `marksController` 7/7, `backlogController` 6/6, `examController` 6/7, `attendanceController` 7/10). In dev the old global handler also appended `stack`. All of these are now masked at the response boundary (§5) — the code was not rewritten, so behaviour is unchanged apart from what leaves the server.

**c) Authentication and authorisation answers were developer-facing.**
`"Access denied. No token provided"`, `"Invalid or expired token"`, `"Access denied. Allowed roles: Admin"`, and eight controllers returning the bare string `"Access denied"`. These are the most frequently seen errors in the product. They now read as sentences with stable `code`s (§5, §8).

**d) A failed password change wiped the form.**
`src/Pages/Faculty/ChangeCredentials.jsx` called `reset()` in `finally`, so any failure cleared all three fields while showing the error. The reset is gone; the typed values survive a recoverable failure.

**e) Twelve silent failures hid real problems from users.**
15 `catch` blocks were empty or `console.error`-only. Fixed (user-visible message, no behaviour change):

| File | Was |
|---|---|
| `Faculty/EnterExamMarksFaculty.jsx` | 4 empty catches — a failed dropdown load left an empty `<select>` with no explanation; now an inline alert (and the lists are cleared honestly) |
| `Student/GenerateHallTicketStudent.jsx` | exam fetch + ticket generation logged only; an empty `data[0]` silently showed nothing; now a message, and "no hall ticket available" is stated explicitly |
| `Student/ManageProfileStudent.jsx` | profile load / save failures logged only (save failure looked like success) |
| `Admin/ManageProfileAdmin.jsx` | same |
| `Admin/ManageSettingsAdmin.jsx` | feature-flag load/toggle failures logged only; the switch visibly snapped back with no reason |
| `Admin/ManageDepartmentsAdmin.jsx`, `ManageRegistrarsAdmin.jsx`, `ManageUsersAdmin.jsx` | college lookup failures swallowed, leaving an empty dropdown |
| `Faculty/ViewSessionPlanFaculty.jsx` | session status update failures logged only |
| `utils/pdfGenerator.js` | PDF failures swallowed (`console.error`), so "Download PDF" did nothing; now returns `true/false` and all five call sites report it |

Remaining intentional ones (documented, not hidden failures): `Dashboard.jsx` logout (`catch { /* clear session anyway */ }`) and two `JSON.parse` guards in `utils/auth.js`.

**f) Cost-sharing module checklist (prompt §8), re-verified against the shipped code and the running API.**

| Requirement | Status |
|---|---|
| Create schema / update endpoint / student identifier | contract in `backend/src/routes/costSharingRoutes.js` + `costSharingService.js`; frontend uses only those |
| Academic year / semester values | `YYYY/YYYY` + `I`/`II`, normalised in `frontend/src/utils/costSharing.js`; API rejects `III` with `INVALID_SEMESTER` (verified live) |
| Numeric formats | `parseMoneyToCents` on the server; the client formats with `formatMoney`, never re-computes totals for submission |
| Backend-authoritative total | the form displays the server's `total_obligation`; no total is sent as trusted input |
| Refresh of signing / clearance state | `CostSharingAgreementDetailsPage.refreshAll()` reloads agreement **and** eligibility after sign/clearance; clearance page reloads after a status change |
| Summary from backend | `GET /students/:id/summary` drives the student page; no client-side summation |
| Eligibility via backend validation | `GET /students/:id/eligibility` — `/api/students` is Admin-only, so Finance falls back to manual student-ID entry (by design, documented) |
| Pending / unsigned / hold wording | explicit, distinct states in the table and detail card |
| No success before clearance | clearance is a separate action with its own server response; the UI never announces registration/clearance as complete without the backend confirming |
| No admin operations on student pages | student pages are read-only; the API enforces it (`PATCH …/clearance` as a student → 403, verified live) |
| Total not labelled as unpaid balance/debt | wording is "total obligation", with a note that settlement data does not exist yet |
| Backend reason shown when provided | `COST_SHARING_HOLD` and student-facing reasons are displayed verbatim |

## 4. API contract mismatches

| # | Mismatch | Action |
|---|---|---|
| 1 | Validation responses used `details:[{field,message}]`; the prompt/planned client expected `errors` | backend now returns **both** `errors` and `details` (same array) — backwards compatible; the mapper reads either |
| 2 | `validate.js` headline was the first Zod message, which for a missing key is `"Invalid input: expected string, received undefined"` | headline is now "Please review the highlighted fields…", and the per-field messages are humanised ("Department ID is required.") — schema-authored messages are preserved |
| 3 | Login answers 403 with `"Access Denied"` for an inactive account, and `LoginPage` compared that exact string (a wording change would silently break the message) | backend sends `code: "ACCOUNT_INACTIVE"` + a sentence; the page no longer string-matches |
| 4 | `GET /api/students` and `GET /api/fee-status/…students` return a **bare array**, while everything else returns `{success,data}` | left as-is for compatibility; the only consumer (cost-sharing form) already handles both shapes via `Array.isArray`. Documented in §14 |
| 5 | `GET /api/auth/login` expects `username` while several scripts/docs use `identifier` | documented; `LoginPage` sends `username` (verified live 200). No change to the endpoint |
| 6 | Academic-year formats differ by module: cost-sharing `2026/2027`, marks/exams pages `2023-24`, semesters `Fall`/`II` | not changed — each endpoint is internally consistent; flagged in §14 |
| 7 | `GET /api/students/:id` (legacy controller) answers 500 with a generic body but 400 for missing fields, and creates a transaction before `try` | documented in §14 (no business change made) |
| 8 | 124 backend routes have no frontend caller (timetables, `notifications/my`, `profile/upload`, `fee/pay`, most `/api/reports/*`) | informational — the UI simply does not expose them yet |

## 5. Backend error-handling improvements

New `backend/src/middleware/errorResponses.js` (+ `requestContext.js`), installed once in `app.js`:

1. **Correlation id first.** `requestContext` runs before CORS/helmet/body parsing, so even a rejected origin gets `X-Request-Id`, `req.requestId` and a matching log line. `X-Request-Id` is CORS-exposed so the browser can read it.
2. **One sanitiser for every JSON response.** `errorResponseSanitizer` wraps `res.json`, so the 212 legacy handlers need no edit:
   * `5xx` → `{success:false, code:"INTERNAL_ERROR", message:"Something went wrong…", requestId}`; the real message/stack goes to the server log only. A database outage becomes 503 "temporarily unavailable" instead of a generic 500.
   * `4xx` → the message is kept (it is written for the user), unless it contains driver/SQL/stack/path text, in which case it is mapped: duplicate → 409 `DUPLICATE_RECORD`, foreign key → 409 `RELATED_RECORD`, connection → 503 `SERVICE_UNAVAILABLE`, missing table/column → a neutral message.
   * `stack` is always removed; technical entries inside `errors`/`details` are dropped.
   * `requestId` is added to every answer.
3. **Terminal handler rewritten** (`errorHandler`): maps `SequelizeUniqueConstraintError` → 409, `SequelizeForeignKeyConstraintError` → 409, `SequelizeValidationError` → 400 with `errors[]`, `SequelizeConnection*` → 503, `SequelizeTimeoutError` → 504, body-parser `SyntaxError` → 400 `INVALID_JSON`, `entity.too.large` → 413, CORS refusal → 403 `CORS_BLOCKED`. Unknown exceptions never leak `message` or `stack` (previously they did outside production).
4. **404 handler** now answers `{success:false, code:"ROUTE_NOT_FOUND", message, requestId}` instead of echoing the raw URL into a loose text body.
5. **Terse answers widened centrally**: the eight `403 {message:"Access denied"}` handlers and similar `"Unauthorized"`/`"Forbidden"` bodies now read "You do not have permission to perform this action." / "You are not signed in…".
6. **Logging** (`logFailure`): one JSON line per failure with `type, requestId, method, path, status, code, userId, role, detail`; credential-bearing paths (`/auth/login`, `reset-password`, `/profile/upload`) never log the detail; `redact()` masks anything shaped like a password/token and truncates long text. Routine 400/404 answers are not logged as incidents (Morgan already prints them) — 401/403/409/429/5xx are.
7. No `catch` was deleted and no handler was rewritten: rejected promises were already routed to the handler in Express 5; the change is about **what leaves** the server.

## 6. Frontend error-handling improvements

`src/utils/apiError.js` was extended (still one function for pages, same signature):

* `getApiErrorMessage(error, fallback)` — unchanged API; smarter inside.
* `getApiErrorDetails(error)` → `{message, status, code, fieldErrors, requestId, isSessionError, isPermissionError, isValidationError, isRetryable, isCanceled}` for pages that need more than a sentence.
* `getFieldErrors(error)` → `{field: message}`, reading `errors[]` (current) and `details[]` (legacy), dropping technical entries.
* Offline / `ERR_NETWORK` / `ECONNABORTED` timeouts / `ERR_CANCELED` are distinguished; cancellation yields an empty message so pages can ignore it silently.
* HTML responses (dev proxy, gateway) and JSON blobs are never rendered.
* Messages keyed by backend `code` first (`NOT_SIGNED_IN`, `SESSION_EXPIRED`, `FORBIDDEN`, `VALIDATION_ERROR`, `DUPLICATE_RECORD`, `RELATED_RECORD`, `SERVICE_UNAVAILABLE`, `TERM_READ_ONLY`, `INFO…`, `INVALID_JSON`, …), then by status (400/401/403/404/408/409/413/422/423/429/500/502/503/504) — a 403 no longer reads like a 404.
* 5xx answers get `(Reference: <requestId>)` appended, so what the user sees on screen matches the server log line.
* Defence in depth: `isUserFacingMessage()` rejects SQL/driver/stack/path/HTML-looking text even if a backend regression lets it through.

`src/api/axios.js`:

* sends a generated `X-Request-Id` on every request (correlates with the backend and with the reference shown in the message);
* attaches `Authorization: Bearer` when a legacy localStorage token exists (two pages still store one); the cookie remains the primary credential;
* **one** redirect on 401, not one per in-flight request (`redirecting` latch), skipped on the login page and for `/api/auth/*` calls, preserving the intended page as `/LoginPage?from=…`;
* keeps the mapped sentence on the error object (`error.userMessage`) so future call sites cannot re-implement the rules.

`LoginPage` now honours `?from=` (validated: must start with `/` and not `//`, so no open redirect) as well as the router state set by `ProtectedRoute`, and drops the dead `"Access Denied"` string comparison.

## 7. Validation improvements

* `formatValidationError` returns `{success:false, code:"VALIDATION_ERROR", message, errors[], details[]}`; the field list is identical in both keys.
* `humanizeField()` / `humanizeValidationMessage()` convert Zod's developer wording into a sentence a person can act on ("Department ID is required.", "Department name is too short."), while preserving any message the schema author wrote. Applied to body, query and params validators.
* The form-side half of validation is unchanged in behaviour but every validation toast/alert now goes through the mapper, so per-field text reaches the user even when a page only has a single `error` string.
* Verified the admin forms still send the fields the schemas require (`department_id`, `department_code`, …) — no client/server field-name mismatch was found in the modules audited.

## 8. Auth / authz fixes

* Backend 401s are now `NOT_SIGNED_IN` ("You are not signed in. Please sign in to continue.") or `SESSION_EXPIRED` ("Your session has expired. Please sign in again."); 403s are `FORBIDDEN` with a user sentence, and the allowed-role list is no longer shown to the user (it stays in the log line with `userId`/`role`).
* `/api/auth/me` returning an inactive user now answers 401 `SESSION_EXPIRED` instead of the ambiguous `"Session invalid or user inactive"`.
* Inactive login is `403 ACCOUNT_INACTIVE` with an actionable sentence.
* 401 handling is a single latched redirect; `/api/auth/login` is exempt so a wrong password is never treated as an expired session. No redirect loop is possible: the login page makes no authenticated call, and `ProtectedRoute` uses router navigation (not a hard reload) for its own guard.
* Role enforcement stays backend-authoritative: verified live that a Student session gets 403 on the agreements list and 403 on another student's summary (`"You do not have permission to view another student's cost-sharing summary"`), while their own summary is 200. Frontend hiding is convenience only — the API remains the gate.
* No token-refresh mechanism exists in this codebase (httpOnly cookie + fixed JWT expiry); this was verified and is **not** claimed as present.

## 9. Loading / empty / success / error state improvements

* All success toasts remain tied to a confirmed response — none are optimistic. The only optimistic UI (settings switches) now reverts **and** explains.
* Fixed cases where an empty or failed answer looked like success: hall ticket (empty `data` array), profile save (silent failure), PDF generation (silent failure), feature-flag toggle (silent revert), session-plan status update.
* Data-driven cost-sharing pages keep the shared `useAsyncData` + `States` trio (loading / empty-with-action / error-with-retry), and reload after every mutation.
* Judgement calls left alone: form-only pages (e.g. `AddSubjectAdmin`, `CreateExamAdmin`) have no list to be empty; they show submission feedback via toast and disable the submit button while in flight.

## 10. Files created

| File | Purpose |
|---|---|
| `backend/src/middleware/requestContext.js` | correlation id, `redact()`, structured `logFailure()`, `looksTechnical()` |
| `backend/src/middleware/errorResponses.js` | `errorResponseSanitizer`, `classifyTechnicalMessage`, `sanitizeBody`, `notFoundHandler`, `errorHandler`, safe-message catalogue |
| `backend/tests/apiErrors.test.js` | 19 tests for the new contract |
| `frontend/scripts/test-api-errors.mjs` | 21 checks for the shared error mapper (incl. one server-rendered assertion) |
| `frontend/scripts/audit-api.mjs` | frontend↔backend contract audit tool |
| `docs/audits/API_INTEGRATION_ERROR_REPORT.md` | this report |

## 11. Files modified

**Backend (4):** `app.js` (request id, sanitiser, new 404/error handler, CORS `exposedHeaders`), `src/middleware/validate.js` (envelope + humanised messages), `src/middleware/authMiddleware.js` (401/403 codes and sentences), `src/controllers/authControllers.js` (inactive login, `/auth/me`).

**Frontend (38: 37 under `src/` + `package.json`):**
`src/api/axios.js`, `src/utils/apiError.js`, `src/utils/pdfGenerator.js`, `src/Pages/LoginPage.jsx`, `src/Pages/RegisterPage.jsx`, `src/Pages/Classroom.jsx`,
`src/Components/{InstitutionalHierarchyTree, RegistrarHierarchyView, StudentHistoryWorkspace}.jsx`,
`src/Pages/Admin/{AdminPanelDashboard, AddClassAdmin, AddExamTimeTableAdmin, AddFacultyAdmin, AddStudentAdmin, ClasswiseReportAdmin, DatewiseReportAdmin, ManageCollegesAdmin, ManageDepartmentsAdmin, ManageProfileAdmin, ManageRegistrarsAdmin, ManageSectionsAdmin, ManageSettingsAdmin, ManageSubjectsAdmin, ManageUsersAdmin, OverallClassReportAdmin}.jsx`,
`src/Pages/DepartmentHead/DepartmentHeadDashboard.jsx`,
`src/Pages/Faculty/{ChangeCredentials, EnterExamMarksFaculty, FacultyPanelDashboard, SectionRosterFaculty, ViewSessionPlanFaculty}.jsx`,
`src/Pages/Registrar/RegistrarPanelDashboard.jsx`,
`src/Pages/Student/{CourseAuditStudent, CourseRegistrationStudent, GenerateHallTicketStudent, ManageProfileStudent, ViewExamResultStudent}.jsx`,
`package.json` (`test:api-errors`; `test` and `verify` now include it).

No file was rewritten wholesale; diffs are the mechanical mapper swap plus the targeted fixes listed in §3 and §6.

## 12. Tests added

**Backend — `tests/apiErrors.test.js` (19 tests, `node:test`):** request-id reuse/generation and header echo; `redact()`; technical-text detection; duplicate/FK/connection classification; 5xx masking (message, stack, no driver-specific/path text); 4xx domain message preserved; technical 4xx mapped; technical `errors[]`/`details[]` entries stripped; terse 401/403 widened; non-object bodies untouched; `res.json` wrapping for a legacy handler; Sequelize mapping table (unique/FK/connection); `SequelizeValidationError` → `errors[]`; unknown exception leaks nothing; malformed JSON → 400; 404 shape; validation envelope (`errors` + `details`, headline, field list); `humanizeField` / `humanizeValidationMessage`.

**Frontend — `scripts/test-api-errors.mjs` (21 checks):** network, offline, timeout, cancellation; 401 (both a bare status and a backend sentence); 403; 404; 409 duplicate; 422 term lock; 429; 5xx with SQL/stack + reference id; 5xx with a known `code`; HTML gateway page; validation `errors[]`; legacy `details[]`; technical field messages dropped; `isUserFacingMessage`; unknown-shape fallback; `COST_SHARING_HOLD` message; and a rendered `ErrorState` that must show the mapped sentence and must not show `Sequelize`.

**Tooling — `scripts/audit-api.mjs`:** contract audit (154 calls / 247 routes), exits non-zero on any unmatched call or method.

## 13. Tests executed and results

| Command | Result |
|---|---|
| Legacy backend test run (local harness at audit time) | **51 tests, 50 pass, 1 fail** |
| `cd frontend && npm run verify` | lint **0 errors / 35 warnings**; `audit:routes` 93 paths / 83 lazy / 84 pages; `test:cost-sharing` **20/20**; `test:api-errors` **21/21**; `smoke` **84/84 pages render**; `build` ✓ (~9 s) |
| `node scripts/audit-api.mjs` | 154 frontend calls vs 247 backend routes — **0 unresolved** |

**The honest failure:** `tests/phase3Services.test.js › Phase 3 enrollStudentInSection enforces prerequisite and duplicate checks` — returns `STUDENT_NOT_FOUND/404` instead of `PREREQUISITE_MISSING/422`. This is the **pre-existing** legacy `src/model` service failure recorded before this task (it also failed at 32/33 in the previous round); it is unrelated to the changes here and was not masked or skipped.

**Manual / live checks** (backend `:5000` + Vite `:5173`):

| Check | Result |
|---|---|
| `GET /api/nope-route` | 404 `ROUTE_NOT_FOUND` + `requestId` + `X-Request-Id` header (through the proxy too) |
| unauthenticated `GET /api/cost-sharing/agreements` | 401 `NOT_SIGNED_IN` "You are not signed in…" |
| bogus cookie `GET /api/students/me/overview` | 401 `SESSION_EXPIRED` "Your session has expired…" |
| Student → `GET /api/cost-sharing/agreements` | 403 `FORBIDDEN` "You do not have permission…" (was `"Access denied"`) |
| Student → own summary | 200 with `total_obligation: "2850.00"`, `clearance_status: "HOLD"` |
| Student → another student's summary | 403 "…view another student's cost-sharing summary" |
| `POST /api/departments` missing fields | 400 `VALIDATION_ERROR`, `errors[]` + `details[]`, "Department ID is required." |
| duplicate department | 409 "Department ID or code already exists" (controller message preserved) |
| malformed JSON body | 400 `INVALID_JSON` "The request could not be read…" |
| request with a disallowed `Origin` | **403 `CORS_BLOCKED`** — previously a 500 that echoed `err.message` *and* (in dev) the full stack to the client |
| server log for the above | one JSON line each with `requestId`, `method`, `path`, `status`, `code`, `userId`, `role` — no request bodies, no tokens |

## 14. Remaining integration problems

1. **Array-shaped endpoints.** `GET /api/students` and `GET /api/fee-status/…` still return a bare array. Left for compatibility; the single consumer tolerates both. Standardising them would need a coordinated change with any non-frontend client.
2. **Academic-year/semester dialects.** `2026/2027` (cost-sharing), `2023-24` (marks/exam pages), `Fall`/`II` (semesters). Each endpoint validates its own format, so nothing is broken, but a shared helper would remove a class of mistakes.
3. **Legacy vs 3NF model trees.** `src/model/*` controllers (e.g. `studentController.createStudent`, `feeStatusController`) behave differently from the `src/models` services: they open a transaction before `try`, use `req.user.course_id`, and return 500 with generic bodies for constraint failures. The sanitizer makes those safe, but the code still conflates "not found" and "server error".
4. **No finance role in the redirect map.** `authControllers` has no landing path for a Finance account; a finance user has to navigate manually (pre-existing, unchanged).
5. **No student directory for Finance.** `/api/students` is Admin-only, `/api/registrar/students` is Admin+Registrar, so the cost-sharing form falls back to manual student-ID entry.
6. **Notification and report endpoints used by no page** (124 routes). Either they are future work or dead weight — worth a decision.
7. **Fee module has no UI.** Its endpoints are unaudited end-to-end because nothing calls them.
8. **Single 30 s timeout, no per-call override.** Long report uploads would need a longer timeout; no page currently sets one.
9. **`console.error` remains in the frontend** for client-side technical detail (browser console only). It never reaches a user, but there is no client-side error reporter.
10. **35 lint warnings** (pre-existing patterns: mostly `react-hooks/exhaustive-deps`) were not chased, to avoid changing data-loading behaviour in this task.

## 15. Modules not fully audited

Examined to the level of routes, error paths and (for most) their pages, but **not** exercised end to end: registration/enrollment (backend transactions only skimmed), attendance and marks deep flows, session planning, learning materials, exams/hall tickets beyond the error paths fixed here, notifications, feedback, reports, audit logs, feature-flag settings, and the entire fee module (no frontend). The shared client, mapper and backend sanitizer apply to all of them, but "the transport is now safe" is not the same as "the module is verified".

## 16. Recommended next steps

1. Delete or wire up the 124 uncalled backend routes; add `scripts/audit-api.mjs` to `npm run verify` (it is ready, but a failing baseline would block CI until §14.1/§14.3 are settled).
2. Replace the remaining raw `error.message` 500 handlers with explicit `PHASE`-style domain errors — the sanitiser already protects users, but the log loses intent (`"Internal error"` vs `"Semester closed"`).
3. Normalise the array-shaped endpoints to `{success,data}` in one coordinated change (backend + the one consumer + tests).
4. Add a shared `academicYear`/`semester` normaliser used by both sides.
5. Add field-level binding of `getFieldErrors()` to the admin forms (the data is already in the response; today only page-level alerts use it).
6. Add a Finance landing route and a Finance-readable student lookup so the cost-sharing form does not need manual IDs.
7. Promote the frontend test scripts into a real runner when the team accepts a test dependency (the current `node:test`-free scripts work but are not discoverable).
8. Wire the correlation id into any future log aggregation, so a user quoting "Reference: …" resolves to a single log line.
