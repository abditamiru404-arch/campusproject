# Development Test Accounts

The MySQL development seeder in `backend/src/database/initDevDb.js` creates one account for each evaluable actor. These are development credentials only; do not use them in a shared or production environment.

Unless `DEV_SEED_PASSWORD` is overridden, every account uses:

```text
Password@123
```

| Username | Role | Landing page | Purpose |
| --- | --- | --- | --- |
| `admin` | `Admin` | `/admin/Dashboard` | Administration and governance |
| `centralregistrar` | `central_registrar` | `/registrar/dashboard/central` | University-wide registrar workflow |
| `collegeregistrar` | `college_registrar` | `/registrar/dashboard/college` | Single-college registrar workflow |
| `departmenthead` | `DepartmentHead` | `/department-head/dashboard` | Department-scoped workflow |
| `faculty` | `Faculty` | `/faculty/dashboard` | Section, attendance, marks, and teaching workflows |
| `student` | `Student` | `/student/dashboard` | Self-service academic workflows |
| `finance` | `FinanceOfficer` | `/finance/dashboard` | Cost-sharing agreements and clearance |

## Create and seed the MySQL development database

From `backend/`:

```bash
npm run db:setup
```

This creates any missing tables and seeds the seven actor accounts plus sample SIS data. It can be rerun without dropping existing tables. To recreate a disposable development schema:

```bash
npm run db:reset:dev
```

To seed the base actor accounts without the optional 3NF demo dataset:

```bash
npm run db:setup -- --skip-phase1
```

The development seeder is safe to rerun without dropping the database. It refreshes
the fixed demo accounts (`admin`, `centralregistrar`, `collegeregistrar`,
`departmenthead`, `faculty`, `student`, and `finance`) with the configured demo
password, active status, and expected role. It also refreshes their demo profiles,
the sample college, department, course, and active term. Other application data is
left in place. The output lists each account as created or updated so you can see
what the seed did before a presentation. The optional SIS sample accounts use
the same `DEV_SEED_PASSWORD` and refresh their role and password too.

## Run the applications

Terminal 1:

```bash
cd backend
npm run dev
```

Terminal 2:

```bash
cd frontend
# The example .env proxies through Vite to http://127.0.0.1:5000.
npm run dev
```

Open `http://localhost:5173/LoginPage` and sign in with one of the development accounts.

## Suggested checks

- Sign in as each actor and confirm the landing page belongs to that role.
- Verify that a student cannot read another student's self-service or cost-sharing records.
- Verify that a college registrar cannot access another college's scoped records.
- Verify that faculty cannot access unauthorized receipt or material records.
- Confirm that login sets an HttpOnly cookie and that the JSON response does not contain the JWT.
- Confirm that logout clears the session and subsequent protected requests return `401`.
- Run the automated checks:

```bash
cd backend
npm test

cd ../frontend
npm test
npm run verify
```

The frontend actor test checks role-to-route and panel-guard consistency. The backend security tests cover cookie authentication, scope boundaries, receipt/material authorization, GPA handling, and related regressions.

The automated backend suite uses fresh temporary MySQL databases. The development app and seeded accounts use MySQL-compatible servers, including XAMPP MariaDB on Windows.
