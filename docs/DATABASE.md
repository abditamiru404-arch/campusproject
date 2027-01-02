# Database Design, Architecture & Normalization

> Developed as an academic project at Haramaya University by Mammazeyin Tadesse (0696/15), Abdi Tamiru (0012/15), Abel Asfawu (0060/15) and Leta Shambe (0667/15).

## Overview

The Haramaya University Student Information System (SIS) uses a relational database managed through **Sequelize ORM**:

- **Development, Testing, and Deployments**: MySQL-compatible servers, including MariaDB supplied by XAMPP, configured through `backend/.env`.
- **Schema and Development Data**: `backend/src/database/initDevDb.js` creates missing tables and seeds development actors and SIS records.

The codebase maintains:
- `backend/src/model/` — Core and extended ERP/SIS Sequelize models (40+ model files).
- `backend/src/models/` — Modular 3NF SIS models (`College`, `Department`, `Course`, `AcademicYear`, `AcademicTerm`, `ClassSection`, `Enrollment`, `SectionAssessment`, `ExamMark`, `Attendance`, `Student`, `Teacher`, `TermAcademicSummary`, `User`, `Role`).
- `backend/src/migrations/` — 40 versioned migration files covering initial ERP tables, associations, 3NF SIS tables, colleges/registrars, and cost-sharing agreements.

---

## Entity-Relationship Overview

```mermaid
erDiagram
    ROLES ||--o{ USERS : "assigned to"
    USERS ||--o| ADMINS : "profile"
    USERS ||--o| REGISTRARS : "profile"
    USERS ||--o| FACULTIES : "profile"
    USERS ||--o| STUDENTS : "profile"

    COLLEGES ||--o{ DEPARTMENTS : "contains"
    COLLEGES ||--o{ REGISTRARS : "scopes"
    DEPARTMENTS ||--o{ COURSES : "offers"
    DEPARTMENTS ||--o{ FACULTIES : "employs"
    COURSES ||--o{ SUBJECTS : "includes"
    COURSES ||--o{ CLASSES : "organizes"
    COURSES ||--o{ STUDENTS : "enrolls in"

    SUBJECTS ||--o{ SUBJECT_PREREQUISITES : "requires"
    SUBJECTS ||--o{ COURSE_SECTIONS : "scheduled as"
    SEMESTERS ||--o{ COURSE_SECTIONS : "runs in"
    FACULTIES ||--o{ COURSE_SECTIONS : "teaches"

    STUDENTS ||--o{ ENROLLMENTS : "registers"
    COURSE_SECTIONS ||--o{ ENROLLMENTS : "holds"
    COURSE_SECTIONS ||--o{ SECTION_ASSESSMENTS : "evaluates"
    SECTION_ASSESSMENTS ||--o{ SECTION_ASSESSMENT_MARKS : "scores"
    STUDENTS ||--o{ SECTION_ASSESSMENT_MARKS : "receives"

    STUDENTS ||--o{ STUDENT_FEES : "billed"
    FEE_STRUCTURES ||--o{ STUDENT_FEES : "defines"
    STUDENT_FEES ||--o{ FEE_PAYMENTS : "settled by"
    STUDENTS ||--o{ COST_SHARING_AGREEMENTS : "signs"
    COLLEGES ||--o{ COST_SHARING_AGREEMENTS : "scopes"
```

---

## Database Normalization (1NF, 2NF, 3NF)

The schema is structured to satisfy First, Second, and Third Normal Forms so institutional, academic, and financial data remain consistent without update anomalies.

### 1. First Normal Form (1NF)
- **Atomic values**: Every column stores a single indivisible value (e.g., `first_name`/`name`, `academic_year`, `term`, `section_code`, integer cent amounts).
- **No repeating groups**: Multi-valued attributes are moved into separate child tables:
  - Subject prerequisites are stored as rows in `subject_prerequisites` (`subject_id`, `prerequisite_subject_id`) rather than a comma-separated list on `subjects`.
  - Assessment components for a subject or section are stored as rows in `subjectcomponents` and `section_assessments` rather than fixed columns (`exam1`, `exam2`, etc.).
  - Student marks and backlog retake attempts are stored as individual rows in `studentmarks`, `section_assessment_marks`, and `backlogattempts`.
- **Primary keys**: Every table defines an explicit primary key (`user_id`, `college_id`, `department_id`, `course_id`, `subject_id`, `section_id`, `enrollment_id`, `agreement_id`, etc.).

### 2. Second Normal Form (2NF)
- **No partial dependencies on composite keys**: Non-key attributes depend on the entire primary key, not only part of it.
  - `enrollments` links `student_id` and `section_id` with enrollment-specific attributes (`status`, `enrolled_at`, `dropped_at`, `final_grade`), while section attributes (`room`, `schedule_summary`, `faculty_id`, `semester_id`) remain in `course_sections`.
  - `subject_prerequisites` stores only the relationship `(subject_id, prerequisite_subject_id)` with a unique composite index `uq_subject_prereq`, while subject metadata stays in `subjects`.
  - `studentpersonaldetails` and `employeepersonaldetails` isolate personal contact/demographic records from core identity (`users`) and academic/employment records (`students`, `faculties`).

### 3. Third Normal Form (3NF)
- **No transitive dependencies**: Non-key attributes depend only on the primary key, not on another non-key attribute.
  - **Institutional hierarchy**: `colleges` -> `departments` (`college_id`) -> `courses` (`department_id`) -> `subjects` (`course_id`). A subject does not duplicate `college_name` or `department_name`; those are resolved via foreign keys.
  - **Role & Profile separation**: `roles` stores role definitions; `users` references `role_id` and holds authentication credentials (`username`, `password`, `email`); role-specific attributes live in `admins`, `registrars`, `faculties`, and `students`.
  - **Semester & Term separation**: `semesters` (`academic_year`, `term`, `start_date`, `end_date`, `add_drop_deadline`, `is_active` with unique index `uq_semesters_year_term`) is referenced via `semester_id` by `course_sections` and term-scoped workflows.
  - **Financial & Cost-Sharing separation**: `feestructures` defines fee schedules, `studentfees` tracks per-student obligations, `feepayments` records payment transactions, and `cost_sharing_agreements` stores agreements scoped by `student_id` and `college_id` with monetary amounts stored as exact integer cents (`tuition_cents`, `accommodation_cents`, `food_cents`, `stipend_cents`, `total_obligation_cents`).

---

## Table & Model Inventory

| Domain | Tables / Models |
| --- | --- |
| **Identity & Access** | `roles`, `users`, `admins`, `registrars`, `faculties`, `students`, `studentpersonaldetails`, `employeepersonaldetails`, `audit_logs` |
| **Institutional Hierarchy** | `colleges`, `departments`, `courses`, `classes`, `subjects`, `subject_prerequisites` |
| **Scheduling & Enrollment** | `semesters`, `course_sections`, `enrollments`, `timetables`, `sessionplannings` |
| **Teaching, Attendance & Assessment** | `attendances`, `subjectcomponents`, `section_assessments`, `section_assessment_marks`, `exams`, `examtimetables`, `studentmarks` |
| **Results & Academic Standing** | `results`, `semesterresults`, `subjectresults`, `backlogs`, `backlogattempts`, `term_academic_summaries` |
| **Finance & Cost Sharing** | `feestructures`, `studentfees`, `feepayments`, `cost_sharing_agreements` |
| **Communication, Resources & Config** | `notifications`, `events`, `feedbacks`, `learningmaterials`, `featureflags` |

---

## Schema Management Commands

From `backend/`:

```bash
# Create missing MySQL tables and seed development actors and sample data
npm run db:setup

# Force-reset the configured development database (destructive)
npm run db:reset:dev

# Run backend tests against temporary MySQL databases
npm test
```

Windows/XAMPP setup and database-user permissions are documented in [the backend guide](../backend/README.md).
