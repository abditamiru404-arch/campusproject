# Project Guide: Haramaya University SIS

> Developed as an academic project at Haramaya University by Mammazeyin Tadesse (0696/15), Abdi Tamiru (0012/15), Abel Asfawu (0060/15) and Leta Shambe (0667/15).

## Purpose

The Student Information System replaces disconnected academic records with a unified, role-aware web application. It supports institutional governance, student enrollment, teaching workflows, assessment, financial records, and communication.

The repository is a monorepo with a React frontend and an Express/Sequelize backend.

## Users and responsibilities

| Role | Scope | Main responsibilities |
| --- | --- | --- |
| Administrator | University-wide governance; optional course assignment | Manage users, colleges, departments, registrars, academic catalog, sections, exams, reports, and settings. |
| Central Registrar | All colleges | University-wide academic oversight and records. |
| College Registrar | Assigned college | Student standing, enrollment oversight, academic summaries, and college-scoped records. |
| Department Head | Assigned department | Department courses, sections, academic progress, and related oversight. |
| Faculty / Instructor | Assigned sections and courses | Rosters, attendance, assessments, marks, session plans, and learning materials. |
| Student | Own academic records | Enrollment, schedule, attendance, results, transcripts, hall tickets, profile, and feedback. |
| Finance Officer | Cost-sharing workflow | Agreements, signing, clearance, and related financial records. |

The exact permissions are enforced by backend middleware and controllers. Frontend panels and route guards mirror those permissions for usability.

## Main workflows

### Academic structure

Administrators and authorized governance roles manage colleges, departments, semesters, courses, subjects, prerequisites, sections, and user accounts. Registrar and department-head workflows are scoped to their assigned organizational unit.

### Enrollment

Students and authorized registrar users can enroll in active sections. The backend checks the term, deadlines, prerequisites, duplicate enrollment, credit load, and section capacity. Enrollment changes use transactions and update section counts consistently.

### Teaching and assessment

Faculty can work with assigned section rosters, attendance, assessments, marks, and session plans. Admin workflows support exams, components, result generation, rankings, and backlogs. Students can view their own results and academic transcripts.

### Finance and cost sharing

Fee structures, student fees, payments, and PDF receipts are available through the backend. Cost-sharing agreements have explicit signing and clearance states. Access is role- and college-scoped; students can access only their own records.

### Communication and resources

The application includes notifications, events, faculty feedback, learning materials, hall tickets, profiles, and feature flags.

## Delivery and quality checks

The final project includes:

- Backend model, migration, controller, middleware, and service layers.
- Frontend role-based pages and shared UI components.
- Backend SQLite regression tests and frontend authentication/API/actor checks.
- Route auditing, render smoke tests, linting, and production builds.
- Seeded development accounts for local evaluation; see [Test accounts](testing/TEST_ACCOUNTS.md).

## Documentation map

- [Architecture](ARCHITECTURE.md): request flow, layers, integrations, and security boundaries.
- [Database & Normalization](DATABASE.md): ER diagram, 1NF/2NF/3NF normalization, and table inventory.
- [Actor Sequence Diagrams](SEQUENCE_DIAGRAMS.md): per-actor end-to-end request and authorization flows.
- [Business logic](BUSINESS_LOGIC.md): workflow rules and state transitions.
- [Features and modules](FEATURES_MODULES.md): API and frontend module reference.
- [Technical guide](TECHNICAL_DOCUMENT.md): setup, configuration, API conventions, and verification.

Historical audit reports remain in `docs/audits/` for reference. They are not the current source of truth when they conflict with the guides above.
