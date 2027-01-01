# Haramaya University SIS

A full-stack Student Information System for academic and administrative workflows.

The repository contains two applications:

- `backend/`: Node.js, Express 5, Sequelize, and a relational database.
- `frontend/`: React 19, Vite, React Router, Axios, and Tailwind CSS.

The applications communicate through REST APIs. Authentication uses a signed JWT in an **HttpOnly cookie**; browser clients do not store or send bearer tokens.

## Included workflows

- Authentication, registration, password reset, profiles, and role-based panels.
- Colleges, departments, semesters, courses, subjects, sections, and prerequisites.
- Student provisioning, enrollment, attendance, session planning, marks, results, backlogs, and transcripts.
- Fee records, receipts, cost-sharing agreements, signing, and clearance.
- Notifications, events, feedback, learning materials, hall tickets, and feature flags.

The backend remains the authority for authentication and authorization. Frontend route guards improve navigation but are not a security boundary.

## Repository layout

```text
backend/
  app.js                 Express entry point and route registration
  src/config/            Database and Sequelize configuration
  src/controllers/       Request handlers and academic/financial workflows
  src/middleware/        Authentication, authorization, validation, and errors
  src/model/             Legacy Sequelize models and associations
  src/models/            Newer SIS model definitions
  src/routes/            HTTP route modules
  src/services/          Reusable domain services
  src/migrations/        Sequelize migrations
  tests/                 Backend and SQLite regression tests
frontend/
  src/api/               Axios client and API-specific clients
  src/Pages/             Role-based and shared page modules
  src/routes/            Protected route guard
  src/utils/             Session, role, and error helpers
  scripts/               Route, rendering, authentication, and UI checks
docs/                    Architecture, project, technical, and testing guides
```

## Requirements

- Node.js 20.19+ or 22.12+ (required by the current Vite toolchain)
- npm
- MySQL 8+ for a shared/production database, or SQLite for local development

## Backend quick start

```bash
cd backend
npm install
cp .env.example .env
```

Edit `backend/.env` with the database, JWT, and optional email settings. Never commit the real `.env` file.

For local SQLite development:

```bash
npm run db:sqlite
npm run start:sqlite
```

The SQLite seeder creates the schema and development accounts. Use a disposable database for testing; do not run the force-reset command against shared data.

For MySQL, create the database and run the migrations with the Sequelize CLI, then start the API:

```bash
npx sequelize-cli db:migrate
npm start
```

The API listens on `PORT` (default `5000`) and binds to `0.0.0.0`.

## Frontend quick start

```bash
cd frontend
npm install
cp .env.example .env
```

Set `VITE_DEV_API_PROXY_TARGET=http://localhost:5000` in `frontend/.env` when using the Vite development proxy, then run:

```bash
npm run dev
```

Open `http://localhost:5173`. For a same-origin production deployment, serve the built SPA and API from the same host or configure `VITE_API_BASE_URL` and the backend CORS allowlist explicitly.

## Verification

```bash
cd backend
npm run test:sqlite

cd ../frontend
npm test
npm run verify
```

`npm test` includes authentication, cost-sharing, API-error, and actor-routing checks. `npm run verify` additionally runs lint, route auditing, render smoke tests, and a production build.

See [test accounts](docs/testing/TEST_ACCOUNTS.md) for disposable development credentials and [the technical guide](docs/TECHNICAL_DOCUMENT.md) for configuration and API conventions.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Project and workflow guide](docs/PROJECT_DOCUMENT.md)
- [Business logic](docs/BUSINESS_LOGIC.md)
- [Features and modules](docs/FEATURES_MODULES.md)
- [Backend guide](backend/README.md)
- [Frontend guide](frontend/README.md)
- [Test accounts](docs/testing/TEST_ACCOUNTS.md)

Historical audit reports in `docs/audits/` are retained for reference; the guides above describe the current application.
