# Haramaya University SIS

A full-stack Student Information System for academic and administrative workflows.

> Developed as an academic project at Haramaya University by Mammazeyin Tadesse (0696/15), Abdi Tamiru (0012/15), Abel Asfawu (0060/15) and Leta Shambe (0667/15).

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
college_ERP_system/
├── backend/
│   ├── app.js                     Express 5 entry point, middleware pipeline, route mounting
│   ├── package.json               Backend scripts (start, dev, db:sqlite, test, test:sqlite)
│   ├── .env.example               Backend environment template (MySQL/SQLite, JWT, CORS, SMTP)
│   ├── src/
│   │   ├── config/                Sequelize CLI config (config.cjs) and DB connector (db.js)
│   │   ├── controllers/           39 domain & workflow controllers
│   │   ├── database/              SQLite dev initializer (initDevDb.js) & 3NF seeder (seedPhase1.js)
│   │   ├── middleware/            Auth, role/scope guards, term lock, validation, error sanitizer
│   │   ├── migrations/            40 versioned Sequelize migrations (ERP + 3NF SIS + cost sharing)
│   │   ├── model/                 42 core & extended Sequelize models + associations
│   │   ├── models/                16 modular 3NF SIS models
│   │   ├── routes/                37 Express REST route modules
│   │   └── services/              11 reusable domain services (enrollment, teaching, fees, etc.)
│   └── tests/                     Backend & SQLite integration/security test suites
├── frontend/
│   ├── index.html                 SPA HTML entry
│   ├── vite.config.js             Vite config, dev API proxy, chunking, preview host rules
│   ├── package.json               Frontend scripts (dev, build, lint, smoke, test, verify)
│   ├── scripts/                   Route audit, render smoke, auth, cost-sharing, and actor checks
│   └── src/
│       ├── App.jsx                Public, shared, and role-protected route definitions
│       ├── api/                   Axios client (cookie credentials, correlation IDs, error mapping)
│       ├── Components/            Shared layout, sidebar, hierarchy tree, and navigation UI
│       ├── context/               Auth/UI contexts (theme, sidebar, toast, confirmation)
│       ├── hooks/                 Custom React hooks
│       ├── Pages/                 Role-based pages (Admin, Registrar, DepartmentHead, Faculty, Student, CostSharing)
│       ├── routes/                ProtectedRoute session verifier
│       ├── ui/                    Reusable buttons, cards, inputs, tables, modals, templates
│       └── utils/                 Role normalization, session storage, API error helpers
└── docs/
    ├── ARCHITECTURE.md            System layers, request pipeline, integrations, security boundaries
    ├── DATABASE.md                Database ER diagram, 1NF/2NF/3NF normalization, model inventory
    ├── BUSINESS_LOGIC.md          Domain rules and workflow state transitions
    ├── FEATURES_MODULES.md        API endpoint prefixes and frontend module catalog
    ├── PROJECT_DOCUMENT.md        Project overview, roles, workflows, and deliverables
    ├── TECHNICAL_DOCUMENT.md      Environment configuration, API conventions, and verification
    ├── testing/TEST_ACCOUNTS.md   Seeded local evaluation accounts
    └── audits/                    Historical audit & gap analysis reports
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
- [Database & Normalization](docs/DATABASE.md)
- [Actor Sequence Diagrams](docs/SEQUENCE_DIAGRAMS.md)
- [Project and workflow guide](docs/PROJECT_DOCUMENT.md)
- [Business logic](docs/BUSINESS_LOGIC.md)
- [Features and modules](docs/FEATURES_MODULES.md)
- [Backend guide](backend/README.md)
- [Frontend guide](frontend/README.md)
- [Test accounts](docs/testing/TEST_ACCOUNTS.md)

Historical audit reports in `docs/audits/` are retained for reference; the guides above describe the current application.
