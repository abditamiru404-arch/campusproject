# Test accounts — one login per actor

Every actor the frontend has a panel for has a seeded account, so a role can be
tested without creating users by hand. All accounts share the same password.

| Username | Password | Role stored in `roles.role_name` | Lands on | Panel |
|---|---|---|---|---|
| `admin` | `Password@123` | `Admin` | `/admin/Dashboard` | Administration (students, faculties, colleges, departments, sections, semesters, users, registrars, settings, notifications, reports, cost-sharing) |
| `registrar` | `Password@123` | `Registrar` | `/registrar/dashboard` | Registrar, college scope |
| `centralregistrar` | `Password@123` | `central_registrar` | `/registrar/dashboard/central` | Registrar, university-wide scope (`scope_type: CENTRAL`) |
| `collegeregistrar` | `Password@123` | `college_registrar` | `/registrar/dashboard/college` | Registrar, single college (`COL001`) |
| `departmenthead` | `Password@123` | `DepartmentHead` | `/department-head/dashboard` | Department Head of `DEP001` (profile `FAC002`) |
| `faculty` | `Password@123` | `Faculty` | `/faculty/dashboard` | Instructor (profile `FAC001`) |
| `student` | `Password@123` | `Student` | `/student/dashboard` | Student `STU001` (self-service) |
| `finance` | `Password@123` | `FinanceOfficer` | `/finance/dashboard` | Finance Officer — cost-sharing module only (no student directory; enter student IDs manually) |

The password comes from the `DEV_SEED_PASSWORD` environment variable and
defaults to `Password@123`. Change it for any shared environment.

## What each actor should be used to test

| Actor | Good for |
|---|---|
| `admin` | Full CRUD, user provisioning, semester/faculty/college management, cost-sharing as a manager |
| `registrar` | Registrar workspace, student standing changes, academic summaries, cost-sharing as a manager |
| `centralregistrar` | University-wide scope: pages that list across colleges |
| `collegeregistrar` | College-scope isolation: a request for another college must be rejected |
| `departmenthead` | `/api/department-head/*` endpoints, single-department scope, sections and marks for that department |
| `faculty` | Section roster, attendance, marks, session planning, learning materials |
| `student` | Self-service pages, and **negative** checks: `/api/cost-sharing/agreements` must answer 403, another student's summary must answer 403 |
| `finance` | Cost-sharing agreements and clearance; `/api/students` is expected to answer 403 (no finance student lookup yet) |

Verified against the running API (SQLite, 2026-12-28):

```
admin             /api/students                              200
admin             /api/registrar/students                    200
registrar         /api/registrar/students                    200
centralregistrar  /api/registrar/students                    200
collegeregistrar  /api/registrar/students                    200
departmenthead    /api/department-head/overview             200
departmenthead    /api/students                              403
faculty           /api/marks/subjects/1                      200
faculty           /api/students                              403
student           /api/cost-sharing/students/STU001/summary  200
student           /api/cost-sharing/agreements               403
finance           /api/cost-sharing/agreements               200
finance           /api/cost-sharing/students/STU001/summary  200
finance           /api/students                              403
```

## Creating the accounts

```bash
# from the repository root
cd backend
npm run db:sqlite                 # create tables + seed (idempotent)
npm run db:sqlite -- --force      # DROP and recreate the SQLite dev database
npm run db:sqlite -- --skip-phase1  # add missing demo rows only, skip the 3NF demo dataset
```

`initDevDb.js` uses `findOrCreate` for every row, so re-running it on an existing
database adds the accounts that are missing **and leaves existing data alone**.
It prints the table above (with each actor's landing page) when it finishes.

The script refuses to run against a non-SQLite database unless `--allow-non-sqlite`
is passed — never seed these accounts into a production MySQL database.

## Running the application

```bash
# terminal 1 — API (port 5000, SQLite)
cd backend && DB_DIALECT=sqlite npm run start:sqlite

# terminal 2 — UI (port 5173, proxies /api to the backend)
cd frontend && npm run dev
```

Then open <http://localhost:5173/LoginPage> and sign in with any row from the
table above.

## Notes and gotchas

* **Login rate limit.** `/api/auth/login` allows **5 attempts per 15 minutes per
  IP in production** and **20 outside production**, so signing in as all eight
  actors in a row works in development. Override with
  `LOGIN_RATE_LIMIT_MAX=<n>`; the counter is in memory, so restarting the API
  clears it. When the limit is hit the API answers `429` with
  `code: "RATE_LIMITED"` and the login page shows "Too many sign-in attempts.
  Please wait a few minutes and try again."
* **Session length.** The JWT cookie lasts 2 hours. When it expires, the next
  request answers 401 and the browser is sent to
  `/LoginPage?from=<the page you were on>&reason=expired`, which shows "Your
  session has expired. Please sign in again to continue where you left off." and
  returns you to that page after signing in.
* **Login is verified before leaving the page.** After a `200` from
  `/api/auth/login`, the page calls `/api/auth/me` once. If the browser refused
  the session cookie — an embedded/iframe context, a different hostname, or a
  cookie-blocking extension — the user sees "You signed in, but the session could
  not be confirmed…" instead of being bounced back to a blank login form. The API
  also returns the token in the response body, which the client sends as
  `Authorization: Bearer`, so the check passes even when cookies are blocked
  (verified: Bearer-only request → `200`).
* **Roles are enforced by the API**, not by the sidebar. Hiding a button is
  convenience only — every role check above was verified with a real session.
* **Changing an account's role.** Roles live in the `roles` table and are joined
  by `users.role_id`. The frontend `src/utils/roles.js` normalises the variants
  (`FinanceOfficer`/`finance_officer`, `DepartmentHead`/`department_head`,
  registrar scopes); keep `backend/src/middleware/scopeMiddleware.js` in sync if
  you add another spelling.
* **Automated guard.** `npm run test:actors` (part of `npm run verify`) asserts
  that each of these roles has a declared route, that its panel guard accepts it,
  and that the API's `roleRedirectMap` sends it to a page that exists. Adding a
  role without a landing page fails that test instead of stranding the user on
  `/unauthorized`.

_Last verified: 2026-12-28, branch `arena/d66b07db-campusproject`._
