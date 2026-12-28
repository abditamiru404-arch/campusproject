# Project Document: Student Information System (SIS)

**Course:** `ECEg-5162: Database Systems`  
**Institution:** Haramaya Institute of Technology / Haramaya University  
**Academic Year:** 2026–2027  
**Repository Structure:** Monorepo (`/backend` + `/frontend`)

---

## 1. Executive Summary & Project Vision
The **Student Information System (SIS)** is a full-stack web application designed to replace manual, paper-based college and university academic administration with a unified, role-isolated digital platform. It models the complete **University → College → Registrar → Department** organizational hierarchy and automates semester management, course catalog & prerequisite enforcement, transactional student course registration, session attendance tracking, assessment marks entry, and GPA/CGPA transcript generation.

---

## 2. Problem Statement, Scope & Out-of-Scope Boundaries
### Problem Statement
Manual registration, disconnected spreadsheets, and unvalidated attendance/grade records lead to:
- Duplicate course enrollments and over-filled class sections.
- Students registering for advanced courses without completing prerequisites.
- Inconsistent attendance percentages and delayed GPA/CGPA reporting.
- Lack of strict role and college-level access boundaries.

### In-Scope Features
- **Authentication & RBAC:** Hashed passwords (`bcrypt`), HTTP-only JWT cookies, `/api/auth/me` session verification, and strict role + scope enforcement.
- **Organizational Hierarchy:** University-level semesters, Colleges, Central & College Registrars, and Departments.
- **Academic Catalog & Sections:** Subjects/courses (credit hours, descriptions, prerequisites) and `CourseSections` (semester, instructor, room, schedule, capacity).
- **Student Registration:** Atomic Add/Drop enrollment with duplicate prevention, seat capacity locking, prerequisite verification, 21-credit limit, and deadline enforcement.
- **Attendance & Grading:** Section/session attendance (`Present`, `Absent`, `Excused`), `0 <= score <= max_score` marks validation, and SGPA/CGPA transcripts.

### Out-of-Scope Guardrails
To keep the `ECEg-5162` SIS prototype focused and cohesive, the following are explicitly out of scope and excluded from role navigation:
- Financial management / fee billing
- Library management systems
- Inventory tracking
- Complex automated timetabling

---

## 3. Stakeholders, Organizational Hierarchy & Role Responsibilities

```
Haramaya University (Academic Terms & Institutional Grading Standards)
  ├── Administrator (University-wide system & catalog governance)
  ├── Central Registrar (University-wide academic oversight; college_id = NULL)
  └── Colleges (e.g., HIT, CCI)
        ├── College Registrar (Scoped strictly to assigned college_id)
        └── Departments (e.g., ECE)
              ├── Faculty / Instructors (Teaching, rosters, attendance, marks)
              └── Students (Registration, schedule, attendance %, GPA/transcript)
```

| Stakeholder / Role | Scope | Core Responsibilities |
| :--- | :--- | :--- |
| **Administrator** | University-wide | Manages user accounts, roles, colleges, central/college registrars, departments, academic semesters, courses & prerequisites, faculty, students, and course sections. |
| **Central Registrar** | University-wide | Oversees all colleges and departments, manages student academic standing, monitors section capacities, and audits university-wide records. |
| **College Registrar** | Single College | Manages student academic standing, monitors section capacities, and oversees departments **strictly within their assigned `college_id`**. |
| **Faculty / Instructor** | Department + Assigned Sections | Views assigned sections and rosters (CSV/Print export), records/updates session attendance (`Present`, `Absent`, `Excused`), and enters/updates assessment marks. |
| **Student** | Department + Self | Registers/drops active-term courses, views personal registered class schedule, inspects attendance %, and prints SGPA/CGPA academic transcripts. |

---

## 4. Complete Feature Breakdown by Role & Module
- **Authentication & Profile:** Login, `/api/auth/me` session hydration, `401` auto-logout redirect, profile management, and password changes.
- **Admin Module:** College CRUD (`ManageCollegesAdmin.jsx`), Department CRUD with cascading College filter (`ManageDepartmentsAdmin.jsx`), Semester creation & activation (`ManageSemestersAdmin.jsx`), Course Section creation (`ManageSectionsAdmin.jsx`), Subject Prerequisites modal (`ManageSubjectsAdmin.jsx`), and Faculty/Student/Class management.
- **Registrar Module:** `RegistrarPanelDashboard.jsx` featuring an active Scope Badge, KPI cards, searchable Student Standing management (`Active`, `Probation`, `Graduated`, `Withdrawn`) with confirmation dialogs, and live Section Capacity utilization bars.
- **Faculty Module:** `SectionRosterFaculty.jsx` (CSV & Print export), `TakeAttendanceFaculty.jsx` (`Present | Absent | Excused` + **Mark All Present/Absent**), `EnterExamMarksFaculty.jsx`, and attendance reports.
- **Student Module:** `CourseRegistrationStudent.jsx` (live credit load `X / 21` & seat capacity bars, prerequisite/deadline/duplicate guards), `MyScheduleStudent.jsx`, `ViewAttendanceReportStudent.jsx`, `ViewExamResultStudent.jsx`, and `AcademicTranscriptStudent.jsx` (printable SGPA/CGPA transcript).

---

## 5. Activity Plan, Milestones & Delivery Schedule

| Milestone | Focus | Deliverables |
| :--- | :--- | :--- |
| **M1–M2** | Proposal & SDD | Problem definition, 3NF ERD, RBAC matrix, and HCI wireframes. |
| **M3** | Database & Core API | 3NF Sequelize models, SQL migrations, `seedSisData.js`, Auth/RBAC/Scope middleware. |
| **M4** | Workflows & Dashboards | Transactional enrollment, section attendance, marks bounds, and 4 role-isolated React dashboards. |
| **M5** | QA & Integration Testing | Unit/integration tests (`npm test`), concurrency/scope/constraint verification, bug fixes. |
| **M6** | Final Delivery & Demo | `PROJECT_DOCUMENT.md`, `TECHNICAL_DOCUMENT.md`, and live demo across all 5 seeded accounts. |

---

## 6. Risk Management, Quality/HCI Assurance & Expected Outcomes
| Risk | Mitigation Strategy |
| :--- | :--- |
| **Concurrent Over-Enrollment** | Wrap enrollment in `sequelize.transaction()` with `t.LOCK.UPDATE` on `course_sections`. |
| **Cross-College Data Leakage** | Enforce `resolveCollegeScope` (`403 Forbidden`) on backend APIs and hide restricted actions in UI. |
| **Accidental Irreversible Actions** | Require `ConfirmDialog` (`useConfirm`) before activating semesters, dropping courses, or changing student standing. |
| **Poor Usability / Confusion** | Apply Nielsen's HCI heuristics: clear Loading/Empty/Error/Success states, human-readable labels, and cascading selectors. |
