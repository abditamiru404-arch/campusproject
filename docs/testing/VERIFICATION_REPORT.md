# Local verification report

Checked on 2027-01-02 against the local MySQL development database, backend,
and Vite frontend.

The full verification set was rerun on 2027-01-02 after the college rename;
the account seed, actor logins, GET route sweep, backend tests, and frontend
verification all returned the results recorded below again.

The development seed was rerun on 2027-01-03. All seven seeded actors logged
in successfully and `/api/auth/me` returned each expected role.

The presentation seed was subsequently rerun against the existing MySQL
database. It reported the same seven accounts as updated, printed the college,
department, course, student, and active term records, and completed without
duplicate-account errors. All seven logins still returned HTTP 200.

## Account seed

- Ran `npm run db:setup` twice. The second run kept the same seven actor
  accounts and did not recreate the old generic `registrar` account.
- The app registrar table now has two seeded accounts: `centralregistrar`
  (`CENTRAL`) and `collegeregistrar` (`COLLEGE`).
- Both seeded college rows now display `College of Electrical and Computer
  Engineering`; the existing college IDs and codes were preserved. The
  `/api/colleges` response returns the new name.
- Logged in through the frontend proxy as all seven documented actors with the
  development seed password; all seven logins returned HTTP 200.

## API reachability

- Parsed the backend router registrations and checked all 118 registered GET
  route patterns through the Vite proxy as each seeded actor: 826 requests.
- Responses: 230 HTTP 200, 67 HTTP 400, 427 HTTP 403, and 102 HTTP 404.
- There were no HTTP 429, HTTP 5xx, or transport failures. The 400 responses
  cover omitted required query fields; the 403 responses cover role guards;
  the 404 responses mostly use placeholder IDs that do not exist in the seed.
- This was a read-only GET smoke pass. It did not submit POST, PUT, PATCH, or
  DELETE requests, which may change data.
- Separately sent safe, empty/minimal Admin-only write requests as both
  registrar actors. Department create/update, section create, and term
  create/update all returned HTTP 403 before changing data.

## Automated checks

- From `backend/`, `npm test` passed. Each backend test file uses a fresh
  temporary MySQL database that the runner drops after that file finishes.
- `frontend/npm run verify`: passed, including lint, route audit, frontend
  tests, actor routing checks, page render smoke test, and production build.
- Frontend route audit checked 93 route paths, 83 lazy imports, and 84 page
  files without broken imports, duplicate paths, or dead sidebar links.
- Actor routing and visible-permission checks passed 34/34; all 84 page
  modules rendered.
- The cost-sharing actor check confirms only Admin, Registrar, and Finance
  actors receive agreement-management links and create/edit routes; students
  receive their self-service summary route. Finance uses manual student-ID
  entry because the existing student-directory endpoints are not authorized
  for Finance, and the API validates that the ID exists.
- ESLint reported existing React hook dependency warnings. The production
  build completed and reported one bundle chunk above 500 kB.

## Session lifetime

- Login and self-registration now read `JWT_EXPIRES_IN` for the signed session
  token and set the HttpOnly cookie to the same duration. The default is one
  day; an unset or invalid value falls back to that default.
- Previously both login paths hard-coded a two-hour token and cookie lifetime,
  despite `.env.example` documenting `JWT_EXPIRES_IN=1d`.
- Backend tests passed, including session duration parsing, and the local API
  health endpoint returned HTTP 200 after the backend restart.

## Fixed during this pass

- `/api/marks/exams` now returns HTTP 400 when `semester` or `academic_year`
  is missing instead of passing an undefined filter to Sequelize.
- `/api/learning-materials/subject` now checks faculty access and the faculty
  profile before reading it, so non-faculty and missing-profile requests get
  403/404 responses instead of HTTP 500.
- Missing fee payments, students, or fee structures now return HTTP 404 from
  the receipt routes rather than HTTP 500.
- Registrar pages no longer show Admin-only department create/edit/delete or
  term create/edit controls. Registrars retain the term activate/close actions
  their backend role allows. The Admin-only section management page is no
  longer linked or routed in the registrar panel; its inert edit/delete icons
  were removed from the Admin page as well.
