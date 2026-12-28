# Haramaya University SIS — Frontend UI/UX, Branding & Responsive Report

**Repository:** `yihune908-bit/campusproject`
**Area:** `frontend/src` (all panels: Admin, Faculty, Student, Registrar, Department head, public/shared)
**Branch:** `arena/719bd877-campusproject`
**Date:** 2026-12-28

---

## 1. Executive summary

The frontend was not rewritten. The existing React 19 + Vite + Tailwind architecture, routing table,
API contracts and page names were kept, and the interface was repaired and unified incrementally
through the ten phases of the brief.

The single most valuable discovery was that most of the visual inconsistency was **not** a matter of
taste: three CSS custom properties that the whole application referenced (`--text-muted`,
`--border-color`, `--bg-card`) **were never defined**, so 500+ utility classes resolved to nothing.
Borders were invisible, muted text inherited full-contrast colour, and cards lost their background.
Aliasing those tokens fixed more visual defects than any redesign could have.

On top of that, a design-system layer (`ui-*`) was added on top of the existing Tailwind setup,
the two competing application shells were reduced to one, ~10 shared components replaced duplicated
markup, and every destructive/spurious interaction that could not actually work against the API was
either fixed to the real endpoint or explicitly removed rather than left to fail silently.

Six classes of **real defects** were found and fixed (not just cosmetic ones):

| # | Defect | Example |
|---|--------|---------|
| 1 | HTTP method / path mismatches vs. the backend | `PATCH /api/colleges/:id` (route is `PUT`), `DELETE /api/admin/users/:id` (no such route), `DELETE /api/semesters/:id` (no such route), `GET /api/terms` (no such route) |
| 2 | Rules-of-Hooks violations that crash at runtime | `useConfirm()` called inside `handleDelete` in 4 pages |
| 3 | Pages that throw on render | `StudentReportAdmin` used an undefined `classes`; `RegisterPage` referenced a removed `motion` |
| 4 | Forms that could never submit | semester creation omitted the required `add_drop_deadline` field and offered a `Winter` term the API rejects |
| 5 | What-if-it-fails confusion | failed fetches rendered the *empty* state ("you're all caught up") instead of an error |
| 6 | Silent failures | `catch {}` blocks that logged to the console and showed nothing |

Verification is now scripted: lint, a route/navigation audit, a server-render smoke test that mounts
**all 78 page modules**, and a production build all run in one command (`npm run verify`).

---

## 2. Scope and constraints honoured

Constraints that shaped every decision:

- **Enhance, don't rewrite.** No new state manager, no component library, no CSS-in-JS, no new
  dependencies. Everything is built from the existing Tailwind + CSS-variable setup.
- **No invented endpoints.** Every request was checked against `backend/src/routes/*`. Where the API
  genuinely has no endpoint, the UI now says so instead of pretending (and the dependency is listed
  in §12).
- **No private-campus financial functionality.** The five fee pages and their routes were removed
  (see §6), as required.
- **No invented branding.** The repository contains no official logo and no verified official colour
  specification; `src/config/branding.js` documents that explicitly and keeps identity configurable
  in one place.
- **Restraint.** Hairline borders, small radii, no gradients, no decorative motion, no template-like
  KPI walls. Where animation existed for decoration only (e.g. `HomePage`, `RegisterPage`) it was
  removed.

---

## 3. What was analysed

| Area | Method | Outcome |
|------|--------|---------|
| Architecture | Read `main.jsx`, `App.jsx` (all 730 lines), `vite.config.js`, `tailwind.config.js`, `index.css` | 84 route paths, 77 lazy imports, 78 page modules, one axios instance |
| Routing | Route-table parse + new audit script | Duplicate routes, alias routes, 2 unrouted dead pages, 5 fee routes |
| Auth & roles | `utils/auth.js`, `routes/ProtectedRoute.jsx`, backend `authMiddleware`/`scopeMiddleware` | Role vocabulary differed across 4 files; consolidated into `utils/roles.js` |
| Navigation | `Components/SideBarDashboard.jsx`, `SidebarContext.jsx`, `SidebarLayout.jsx`, `config/navigationConfig.js` | Two shells, one orphaned; nav omitted existing pages (courses, exams, reports, notifications, hall ticket, learning materials…) |
| Styling | Grep of every `var(--…)` usage against `index.css` | 39×`--bg-card`, 216×`--border-color`, 256×`--text-muted` undefined |
| API integration | Frontend call inventory (113 call sites) vs. every router in `backend/src/routes` | 3 real mismatches + 1 missing-route UI action (see §9) |
| Duplication | Repeated table/form/modal/button markup | Extracted to 6 `ui/common` components + 8 button components |
| Accessibility | Static scans: icon-only controls, `div onClick`, `<img alt>`, labels, focus styles | Icon-only `Edit`/`Delete` fixed; global `:focus-visible` added; no `div onClick` remains |
| Responsive | Fixed widths, `w-screen`, unwrapped tables, grid breakpoints | `w-screen` removed, 900 px grade sheet now scrolls in a container, tables wrapped |
| Performance | Build output + import graph | Route-level code splitting already present; vendor chunks split; `pdf-vendor` lazy |

---

## 4. UI/UX problems found and how they were resolved

### 4.1 Identity and visual language
1. **No brand identity at all.** `tailwind.config.js` had an empty `theme.extend`; buttons were
   `#000000`; the only institutional mark was a hardcoded `bg-indigo-600` "HU" square inside the
   navbar. → Institutional palette tokens (`--brand-*`, `--accent-*`), typographic scale, and
   `config/branding.js` as single source of truth (logo slot included but intentionally empty).
2. **Undefined CSS variables** (see §1). → Aliased in `:root`; verified every `var(--…)` now
   resolves.
3. **Mixed idioms**: `bg-[var(--bg-primary)]`, `dark:bg-gray-800`, `bg-indigo-50`, and
   `bg-[--aboutUs-bg]` (invalid Tailwind syntax → no background rendered at all). → One token
   vocabulary; invalid arbitrary values corrected to `bg-[var(--…)]`.
4. **CSS residue**: `* { margin: 0; padding: 0 }` fighting Tailwind preflight, a `:root, *`
   transition applied to every element, and a `.fee-summary-box` block from the removed financial
   module.

### 4.2 Application shell and navigation
5. **Two shells.** `SideBarDashboard` (+`SidebarContext`) and `SidebarLayout.jsx` both implemented a
   sidebar; the latter was unreachable dead code importing the only copy of `navigationConfig.js`.
   → `SidebarLayout.jsx` and `navigationConfig.js` deleted; nav data lives in
   `config/sidebarNavigation.js`.
6. **Navigation did not match the application.** Admin nav omitted Manage Faculty/Students, Courses,
   Subjects, Exams, Reports, Notifications, Events, Settings; Student nav omitted Learning Materials,
   Hall Ticket, Feedback. Faculty used `?tab=` URLs.
7. **Logout cleared `localStorage` wholesale** (including theme preference) and role inference broke
   when `/api/dashboard` failed, leaving an empty sidebar. → Role now comes from the session record
   first, dashboard payload second; only `user`/`token` are cleared.

### 4.3 Data display
8. **Ad-hoc tables** (~15 hand-rolled `<table>` blocks) with inconsistent alignment, no captions, no
   sorting, no scroll container, and no mobile strategy. → `ui/common/DataTable` + `useClientTable`
   with captions, sortable headers, scroll container, loading/error/empty rows and an explicit
   `renderMobileCard` fallback that *adds* context instead of hiding columns.
9. **Rows without keys / index keys** in list views (notifications, materials, enrollments) → stable
   keys.
10. **Status written as colour only** ("active" green text). → `StatusBadge` renders icon **and**
    label for every state.

### 4.4 States (loading / empty / error / success)
11. Missing loading states → skeleton blocks.
12. Missing error states: the worst case was `NotificationPage`, which told the user "You're all
    caught up!" when the request had **failed**. → `ErrorState` with retry and status-aware wording
    (401/403/404/5xx).
13. Missing empty states with guidance → `EmptyState` with an explanation and, where useful, an
    action ("Clear filter").
14. Failed mutations only logged to `console.error` → `getApiErrorMessage()` + toast.

### 4.5 Feedback and destructive actions
15. `alert()` in 21 files (46 call sites) and `window.confirm()` in 5 → all replaced by the in-app
    toast and `ConfirmDialog`. There is no native `alert`/`confirm` left in `src`.
16. **Two identical "deactivate?" prompts for two different operations** in `ManageFacultyAdmin`
    (status toggle vs. permanent delete of the faculty *and* its login account). → "Deactivate"
    (reversible) and "Delete permanently" (with consequences spelled out).
17. **A "Delete" button that called the account-status endpoint** (`ManageStudentAdmin`) → renamed to
    what it does ("Suspend account") and a real confirmation.
18. **Controls that silently did nothing**: `ManageUsersAdmin`, `ManageCollegesAdmin`,
    `ManageDepartmentsAdmin` all had an `Edit` button whose modal was never rendered. → modals
    implemented against the verified `PATCH /api/admin/users/:id` and `PUT /api/{colleges,departments}/:id`.

### 4.6 Accessibility
19. Icon-only `Edit`/`Delete` controls (lucide icons with `onClick`) → real `<button>`s with text
    and `aria-label`; not reachable-by-mouse-only anymore.
20. No visible focus treatment → single global `:where(a,button,input,select,textarea,[tabindex]):focus-visible`
    ring.
21. `htmlReg=` typo on six labels in `ManageRegistrarsAdmin` (invalid DOM attribute, no label
    association) → `htmlFor` pointing at real ids.
22. Icon+colour-only status → icon+text badges (see 10).
23. `<label>` without a control / duplicate `id`s in rewritten forms → explicit `htmlFor`/`id` pairs.
24. Live regions added for async counts (`aria-live="polite"`) and dialogs use
    `role="dialog"`/`aria-modal`/`aria-labelledby`.

### 4.7 Responsive
25. `w-screen` (100 vw) causing horizontal overflow on `HomePage` and `AboutUs`.
26. A 900 px-wide grade sheet in `ViewExamResultStudent` with a scroll container, but unwrapped
    tables in `StudentHistoryWorkspace`, `FacultyPanelDashboard` and `ViewExamResultStudent`'s inner
    tables → wrapped in scroll containers (information preserved, page never overflows).
27. `AboutUs` centred content at `max-w-[70%]`, which is unusable at 320–390 px → `max-w-3xl`.
28. Fixed sidebars/templates capping content at `max-w-3xl` regardless of table width →
    `DashboardChildPageTemplate` now honours a `width` prop per page.

### 4.8 Code quality (see also §10)
29. 156 `console.*` calls in the frontend, `console.log` of API payloads and form data in production
    paths → `console.log` count is now **0** outside comments; intentional diagnostics use
    `console.error`.
30. Empty `catch {}` blocks introduced by removing console logging during this work were immediately
    replaced with user-visible messages (caught by lint on the next run).
31. `const termOptions = […]; termOptions = res.data…` — assignment to a `const` inside a fetch for a
    non-existent endpoint.

---

## 5. Design system and branding

All of this is additive and lives in the existing files (`src/index.css`, `src/ui/*`), so no build
or styling architecture changed.

**Tokens** (`src/index.css`, `:root` + `.dark`): institutional blue scale (`--brand-50…900`), academic
gold accent, neutral surfaces (`--surface-raised`, `--bg-primary/secondary/hover`), text
(`--text-primary/secondary/muted/light`), borders (`--border-color`, `--border-light`), semantic
(`--success/--warning/--error/--info` with `-bg` and `-text` variants), radii, shadows, focus ring,
and a compatibility block aliasing the legacy names that were undefined.

**Typography**: one scale (`--text-xs…2xl`), tabular numerals for marks and IDs, `ui-wrap-anywhere`
for long institutional names instead of truncation with ellipsis.

**Components** (`ui/common`): `PageHeader`, `States` (`LoadingState` with skeleton/spinner, `EmptyState`,
`ErrorState`), `DataTable`, `TableControls` (`SearchField`, `FilterSelect`, `Pagination`),
`StatusBadge`, `FormField`.

**Buttons** (`ui/Buttons`): `AddButton`, `SaveButton` (with loading state), `CancelButton`,
`EditButton`, `DeleteButton` (danger, honours `disabled`), `ActivateDeactivateButton` (label states the
action, icon+text), `NavigateBackButton`, `SideBarButton`, `SideBarLogoutButton`, `ThemeButton`.

**Feedback**: `ToastContext` (`success | error | info`, stacked, dismissible, `role="status"`) and
`ConfirmContext`/`ConfirmDialog` (tone, explicit confirm label, async-safe).

**Utilities**: `utils/roles.js` (one role vocabulary + `getDashboardPath`), `utils/apiError.js`
(one error-to-message mapper), `hooks/useAsyncData.js`, `hooks/useClientTable.js`.

**Branding** (`src/config/branding.js`): institution name, system name, abbreviation, motto, support
e-mail, optional `logoUrl` (null — no official asset in the repo), palette description, radius and
default theme. The file documents exactly what to change to adopt official assets/colours. No claim
of officiality is made anywhere in the UI.

---

## 6. Pages updated

56 page files modified, 7 deleted, 5 rebuilt from scratch (marked **R**).

**Public / shared**
`HomePage` **R** (institutional header, role entry points, capability grid, no `w-screen`, no
decorative animation) · `LoginPage` · `RegisterPage` (crash fixed) · `ForgotPassword` (toasts,
validation) · `AboutUs` (invalid Tailwind values, `w-screen`, cramped max-width) · `KnowMore` (same) ·
`Unauthorized` (Registrar/department-head redirect) · `PageNotFound` · `NotificationPage` **R**
(loading/error/empty, stable keys, refresh) · `Events` (confirm dialog, toasts) · `Dashboard` (shell,
role resolution, logout) · `ViewTimeTable` (toasts).

**Admin**
`ManageStudentAdmin` **R** · `ManageFacultyAdmin` **R** · `ManageSemestersAdmin` **R** ·
`StudentReportAdmin` **R** · `ManageUsersAdmin` (edit modal, removed non-existent delete) ·
`ManageCollegesAdmin` / `ManageDepartmentsAdmin` (hooks crash, `PUT` methods, edit modals,
accessible row actions) · `ManageRegistrarsAdmin` (`htmlFor`) · `ManageNotificationsAdmin` (confirm
dialog, toast) · `ManageSettingsAdmin` (honest no-op) · `ManageProfileAdmin` · `AddClass`,
`AddFaculty`, `AddStudent`, `AddSubject`, `AddTimeTable`, `AddExamTimeTable`,
`CreateSubjectComponent`, `CreateEvent`, `CreateExam`, `EditClassroom`, `EditEvent`, `EditFaculty`,
`EditNotification`, `EditStudent`, `EditSubject`, `FeedbackEvaluation`, `SendNotification`,
`DatewiseReport`, `OverallClassReport`, `GenerateExamResult` (alerts→toasts, dead code removed).

**Faculty**
`TakeAttendanceFaculty` **R** (lecture reset per section/date, real placeholders, Present/Absent/Excused
group, confirmation before write, sticky save bar) · `EnterExamMarksFaculty` · `UpdateAttendanceFaculty` ·
`SessionPlanningFaculty` · `UpdateSessionPlanningFaculty` · `UploadLearningMaterialFaculty` ·
`ChangeCredentials` · `ViewFeedbackFaculty` · `ViewSessionPlanFaculty` · `FacultyPanelDashboard`
(search-param fix).

**Student**
`StudentPanelDashboard` **R** (`/api/students/me/overview`, KPI tiles) · `ViewAttendanceReportStudent` **R**
(`/api/attendance/student`, no fabricated percentages) · `LearningMaterialStudent` **R** (states,
auth-safe download) · `FacultyFeedbackStudent` · `ViewTimeTableStudent`.

**Removed (out of scope — private-campus financial module)**
`Admin/PayFeeAdmin`, `Admin/CreateFeeStructureAdmin`, `Admin/ViewFeeStructureAdmin`,
`Admin/CheckFeeStatusAdmin`, `Student/PrintFeeReceiptStudent`, their five routes in `App.jsx`, and
`.fee-summary-box` in `index.css`.

**Removed (dead code)**
`Components/SidebarLayout.jsx`, `config/navigationConfig.js`, `Pages/Admin/EditTimeTableAdmin.jsx`
(empty stub, unrouted), and the stray root-level `tmp_semester_fix.jsx`.

---

## 7. Shared components

| Component | Replaces |
|-----------|----------|
| `PageHeader` | 20+ hand-written `<h1>`/description/subtitle blocks |
| `DataTable` | ~15 copy-pasted table blocks; adds caption, sorting, scroll container, states, mobile cards |
| `TableControls` (`SearchField`, `FilterSelect`, `Pagination`) | duplicated search/filter/pager markup |
| `States` (`LoadingState`, `EmptyState`, `ErrorState`) | missing or inconsistent states |
| `StatusBadge` | colour-only status text |
| `FormField` | repeated label+hint+error wrappers |
| `ToastContext` | `alert()` and silent failures |
| `ConfirmContext` / `ConfirmDialog` | `window.confirm()` |
| `useAsyncData`, `useClientTable`, `utils/roles`, `utils/apiError` | duplicated fetch/sort/role/error logic |

---

## 8. Responsive work

Layout rules applied consistently:

- **320–639 px**: single column, `DataTable` renders cards, forms stack, action rows wrap, sticky
  bars stay within the safe area, no horizontal page scroll.
- **640–1023 px**: two-column forms, tables inside scroll containers, sidebar becomes an overlay.
- **1024 px+**: tables get full width (`width="max-w-6xl"` on data pages), KPI grids up to 4 columns.
- **1440 px**: content capped by `max-w-6xl`/`max-w-7xl` so lines of text stay readable.

Concrete fixes: `w-screen` removed (2 pages), tables wrapped (`StudentHistoryWorkspace`,
`FacultyPanelDashboard`, grade sheet), `max-w-[70%]` → `max-w-3xl`, template width prop, `min-w-0`
on flex children that held long names, `ui-wrap-anywhere` instead of truncation for institutional
names, `ui-table-scroll` container for every wide academic table (the 900 px grade sheet scrolls
instead of shrinking its columns — academic data is never hidden).

**Verification level achieved:** static analysis (breakpoint usage, fixed widths, overflow
containers, grid definitions) plus server-side rendering of all pages. **Pixel-level inspection at
1440/1024/768/390/320 px was not executed** because no browser engine is available in this sandbox
and the backend/MySQL stack cannot run here; the dev server is left running so the pages can be
inspected in a real browser (see §11 for the exact checklist).

---

## 9. API integration verification

Method: inventory of all frontend call sites (113 unique method+path pairs) compared against every
router registered in `backend/app.js` (183 routes). Divergences were then read in the controller code
before any change.

| Frontend call (before) | Backend reality | Resolution |
|---|---|---|
| `PATCH /api/colleges/:id` | `PUT /api/colleges/:id` | switched to `PUT` |
| `PATCH /api/departments/:id` | `PUT /api/departments/:id` | switched to `PUT` |
| `PATCH /api/semesters/:id` | `PUT /api/semesters/:id` | switched to `PUT` |
| `DELETE /api/semesters/:id` | no delete route exists | delete action removed; UI states terms are closed, not deleted |
| `DELETE /api/admin/users/:id` | no delete route exists (`adminGovernanceRoutes` exposes overview/users/provision/patch/audit-logs) | delete action removed; "Suspend/Activate" retained |
| `GET /api/terms` | no such route | removed (was also assigning to a `const`) |
| `POST /api/semesters` without `add_drop_deadline`, `term: "Winter"` | schema requires `add_drop_deadline`; term enum is `Fall\|Spring\|Summer` | form now collects every required field; enum matches |
| Download via `window.open(api.defaults.baseURL + …)` | `baseURL` is `undefined` for relative deployments | download through axios (`responseType: "blob"`) |

Contracts **preserved unchanged** (verified against controllers): `/api/students/` returns a bare
array with `User.status`; `PATCH /api/registrars/students/:id/account-status`; `PUT
/api/faculties/active-inactive/:user_id`; `DELETE /api/faculties/:id` (hard delete of faculty *and*
user — labelled "Delete permanently"); `/api/attendance/{classes,students/:class,subjects/:class/:date,lectures/:class/:sub/:date,student}`;
`POST /api/attendance`; `/api/student-results/my-results`; `/api/hall-tickets/my`;
`/api/students/me/overview`.

No endpoint was invented, no mock data is presented as real data, and where data does not exist
(e.g. attendance percentage with zero sessions) the UI prints an explanation instead of `0%`/`NaN`.

---

## 10. Code quality changes

- `StudentReportAdmin` (undefined identifier, crashed on render) → implemented against
  `GET /api/registrars/students` + `/academic-summary`, with states and no client-invented numbers.
- Rules-of-Hooks violations removed in `ManageCollegesAdmin`, `ManageDepartmentsAdmin`,
  `ManageUsersAdmin`, `ManageSemestersAdmin`.
- `RegisterPage` referenced a removed `motion` component → decorative wrapper dropped.
- 46 `alert()` calls across 21 files → toasts with `getApiErrorMessage()`.
- 5 `window.confirm()` → `ConfirmDialog` with explicit labels and consequences.
- `console.log` reduced to zero in application code; `console.error` retained only for diagnostics
  that also surface a user-visible message.
- Dead code removed: unused imports/state/tokens (`token`, `watch`, `isSubmitting`, unused effects),
  empty stubs, orphaned shell and nav config.
- `eslint.config.js`: Node globals for build scripts/config files; the
  `react-refresh/only-export-components` rule is disabled **only** for `src/context/**` (provider +
  hook co-location is deliberate) instead of leaving 4 permanent errors.
- New npm scripts: `audit:routes`, `smoke`, `verify`.
- `vite.config.js`: `allowedHosts` for hosted preview environments, optional dev proxy
  (`VITE_DEV_API_PROXY_TARGET`) so local development does not need a CORS allowlist entry, explicit
  `preview` config. `.env.example` documents both variables.

---

## 11. Tests executed

All commands run from `frontend/`.

| Check | Command | Result |
|---|---|---|
| Production build | `npx vite build` | ✅ `✓ built in ~7.5 s`, 1787 modules, route-level chunks |
| Lint | `npm run lint` | ✅ **0 errors**, 32 warnings — all `react-hooks/exhaustive-deps` (was 93 problems / 68 errors) |
| Route & navigation audit (new) | `npm run audit:routes` | ✅ 84 route paths, 77 lazy imports, 78 page modules — no missing modules, no duplicate sibling paths, no dead sidebar links, no unrouted pages |
| Server-render smoke test (new) | `npm run smoke` | ✅ **78/78 page modules render** inside the real providers (found and fixed 2 rendering crashes) |
| Full verification | `npm run verify` | ✅ lint + audit + smoke + build in one command |
| Dev server | `npx vite --host 0.0.0.0` | ✅ starts, `/` → 200 on both `localhost` and the hosted-preview `Host` header |
| CSS emission | grep of `dist/assets/*.css` | ✅ `ui-btn-primary`, `ui-card`, `ui-input`, `ui-table`, `ui-badge-*`, `ui-page` all present |

Design-token check: every `var(--…)` used in JSX now resolves to a definition in `index.css`.

**Browser checklist still recommended** (needs the backend + MySQL running) at 1440 / 1024 / 768 /
390 / 320 px: sidebar overlay behaviour, sticky save bars, `DataTable` card view, long institutional
names, keyboard-only traversal of the main flows (login → dashboard → manage students → attendance).

---

## 12. Remaining / incomplete work

**Frontend**

1. **30 legacy pages are still structurally legacy.** They were repaired (alerts, states, dead code,
   tokens) but were not rebuilt on `PageHeader`/`DataTable`; doing so is a mechanical follow-up rather
   than new design work.
2. **32 `exhaustive-deps` warnings** remain — each requires a judgement call about re-fetch
   semantics; they are warnings, not defects, and were deliberately not silenced.
3. **No automated DOM/browser test suite** (no Playwright/Vitest in the project, and no browser
   engine in this environment). `npm run smoke` is a server-render guard, not a substitute for
   interaction tests.
4. **`pdf-vendor` chunk is 588 kB** (html2canvas + jspdf) — already isolated and loaded only by the
   hall-ticket/result pages; further reduction needs a different PDF strategy.
5. **Theme audit** was visual, not measurement-based (no contrast-ratio tooling available offline);
   a one-off automated contrast pass is advisable.

**Backend dependencies the frontend cannot solve (documented, not faked)**

6. `PUT /api/attendance/update` and `DELETE /api/attendance/:id` are authenticated but not
   role/ownership-checked — an attendance-integrity hole the UI cannot fix.
7. `POST /api/sections` always returns 400 (Zod strips the id it then requires) — section creation
   from the admin UI cannot succeed.
8. No endpoint to delete a user account, delete a semester, or persist institutional settings; the
   UI now says so instead of offering a broken control.
9. `/api/dashboard` only supports Admin/Faculty/Student/Registrar; other roles get no payload, so the
   UI shows an honest "no summary available" state.
10. `GET /api/students/` is scoped by `req.user.course_id` and returns a bare array; `/uploads` is
    unauthenticated; password-reset role gating and user enumeration are open (backend scope).
11. Duplicate model trees (`src/model` vs `src/models`), dead `termLockMiddleware`/`lifecyclePolicy`,
    a 48 MB SQL dump committed to git and an empty root `.gitignore` remain from the backend audit.

**Environment**

12. The frontend cannot be exercised end-to-end here: no MySQL/backend instance and no browser
    engine. The dev server is running so the live preview can be inspected by a human.

---

## 13. How to run

```bash
# frontend
cd frontend
npm install
npm run dev          # dev server (set VITE_DEV_API_PROXY_TARGET to proxy /api)

npm run verify       # lint + route audit + SSR smoke test + production build
```

Branding: edit `src/config/branding.js` (institution name, motto, support e-mail, `logoUrl`,
palette description, default theme). Colours live as CSS variables in `src/index.css` — no component
reads a colour literal, so adopting official assets/colours never requires touching a page.
