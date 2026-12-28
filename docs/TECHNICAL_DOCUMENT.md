# Technical Document: Student Information System (SIS)

**Course:** `ECEg-5162: Database Systems` — Haramaya Institute of Technology / Haramaya University (2026–2027)  
**Stack:** React 19 + Vite + Tailwind CSS (`/frontend`) | Node.js + Express 5 + Sequelize + MySQL (`/backend`)

---

## 1. Higher-Level System Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    FRONTEND (/frontend — React 19 + Vite)               │
│  ProtectedRoute (/api/auth/me) → Role Layouts (Admin/Registrar/Fac/Stu) │
│  Axios (withCredentials: true + 401 Interceptor) │ Tailwind + Contexts  │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │ HTTP + HTTP-only JWT Cookie
┌───────────────────────────────────▼─────────────────────────────────────┐
│                    BACKEND (/backend — Node.js + Express)               │
│  Helmet │ CORS │ Rate Limiter │ Compression │ Morgan │ CookieParser     │
│  Middleware: authMiddleware → requireRoles → resolveCollegeScope → Zod  │
│  Controllers → Transactions / Services → Sequelize ORM Models           │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │ mysql2 Connection Pool
┌───────────────────────────────────▼─────────────────────────────────────┐
│                    DATABASE (MySQL 8.0 — 3NF Schema)                    │
│  colleges → departments → (faculties, students, subjects)               │
│  semesters → course_sections → enrollments → (attendances, marks)       │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Design Patterns Used
- **Layered MVC + Middleware Guard Pattern (`/backend`):**
  - `routes/*.js`: Defines REST endpoints and composes middleware chains.
  - `middleware/authMiddleware.js`: Verifies JWT from HTTP-only cookie or Bearer header.
  - `middleware/scopeMiddleware.js`: Enforces role access (`requireRoles`) and Central vs. College Registrar boundaries (`resolveCollegeScope`).
  - `middleware/validate.js`: Validates request bodies with Zod (`validateBody`), returning `400 VALIDATION_ERROR` with field-level details.
  - `controllers/*.js`: Implements business workflows and transactions.
- **Transactional Unit-of-Work Pattern:**
  - `enrollmentController.js`, `semesterController.js`, and `attendanceController.js` use `sequelize.transaction()` with `t.LOCK.UPDATE` where concurrent capacity updates occur.
- **Role-Isolated Shell + 4-State UI Pattern (`/frontend`):**
  - `ProtectedRoute.jsx` hydrates user state from `GET /api/auth/me` with an accessible loading indicator.
  - `DashboardChildPageTemplate.jsx` standardizes headers, back navigation, and dark/light theme tokens.
  - Every view explicitly handles **Loading**, **Empty**, **Error (with Retry)**, and **Success (Toast)** states.

---

## 3. Canonical 3NF Database Schema & Constraints
- **1NF / 2NF / 3NF Normalization:**
  - `colleges` (`college_id` PK, `college_code` UNIQUE, `college_name` UNIQUE, `dean_faculty_id`).
  - `registrars` (`registrar_id` PK, `user_id` UNIQUE FK, `scope_type` ENUM `'CENTRAL' | 'COLLEGE'`, `college_id` nullable FK, `scopeMatchesCollege` validation ensuring `CENTRAL ⇒ college_id IS NULL` and `COLLEGE ⇒ college_id IS NOT NULL`).
  - `departments` (`department_id` PK, `department_code` UNIQUE, `college_id` FK, `head_faculty_id` FK).
  - `semesters` (`semester_id` PK, `academic_year`, `term`, `start_date`, `end_date`, `add_drop_deadline`, `is_active`, UNIQUE `(academic_year, term)`).
  - `subject_prerequisites` (UNIQUE `(subject_id, prerequisite_subject_id)`).
  - `course_sections` (`section_id` PK, `subject_id` FK, `semester_id` FK, `faculty_id` FK, `capacity`, `enrolled_count`, UNIQUE `(subject_id, semester_id, section_code)`).
  - `enrollments` (`enrollment_id` PK, `student_id` FK, `section_id` FK, `status`, UNIQUE `(student_id, section_id)`).
  - `attendances` (`ENUM('Present','Absent','Late','Excused')`, UNIQUE `(student_id, subject_id, class_id, date, lecture_no)`).
  - `studentmarks` (UNIQUE `(student_id, subject_id, exam_id, component_id)`, `0 <= marks_obtained <= max_marks`).

---

## 4. End-to-End Flows & API Endpoints

### A. Auth & Scope Resolution
- `POST /api/auth/login` — Verifies `bcrypt` password hash, resolves `Admin`/`Registrar`/`Faculty`/`Student` scope, issues 2h HTTP-only JWT cookie.
- `GET /api/auth/me` — Returns verified user profile (`uid`, `role`, `scope_type`, `college_id`, `course_id`, `name`).
- `GET /api/dashboard` — Returns role-specific dashboard shell data (including `Registrar`).

### B. Hierarchy & Catalog
- `GET/POST/PUT /api/colleges` (`Admin` write; authenticated read)
- `GET/POST/PUT /api/departments?college_id=` (supports cascading filter by `college_id`)
- `GET/POST /api/semesters` & `PATCH /api/semesters/:id/activate` (atomically activates one term)
- `GET/POST /api/subjects/:subject_id/prerequisites` & `DELETE /api/subjects/:subject_id/prerequisites/:prereq_id`
- `GET/POST /api/sections` (auto-scoped to `faculty_id` for Faculty; supports `?page=&limit=` pagination) & `GET /api/sections/:id/roster`

### C. Registrar Oversight
- `GET /api/registrars/overview` — Returns college-scoped counts, departments, students, and section capacities.
- `PATCH /api/registrars/students/:student_id/status` — Updates `academic_status` (`Active`, `Probation`, `Graduated`, `Withdrawn`), returning `403` if outside a College Registrar's `college_id`.

### D. Transactional Student Enrollment & Transcript
- `POST /api/enrollments` — Locks `CourseSection` (`t.LOCK.UPDATE`), enforces active term & `add_drop_deadline` (`422`), `enrolled_count < capacity` (`409`), prerequisites (`422`), 21-credit limit (`422`), and duplicate prevention (`409`), then creates `Enrollment` and increments `enrolled_count`.
- `DELETE /api/enrollments/:id` — Enforces deadline (`422`), sets `Dropped`, decrements `enrolled_count`.
- `GET /api/enrollments/transcript` — Returns student profile, course enrollment history, and `SemesterResult` SGPA/CGPA.

### E. Attendance & Marks
- `POST /api/attendance/section` — Verifies `section.faculty_id === faculty.faculty_id` (`403`), bulk inserts `Present | Absent | Excused` (`409` on duplicate session).
- `POST /api/marks` — Enforces `0 <= marks_obtained <= component.max_marks` (`400`).

---

## 5. Security, Performance & Verification
- **Security:** `bcrypt` hashing, `httpOnly` + `SameSite=Lax` cookies, `helmet`, `cors`, `loginLimiter` (`5 req / 15m`), Zod `validateBody`, `requireRoles`, `resolveCollegeScope`, and Axios `401` interceptor.
- **Performance:** Targeted `include` associations with explicit `attributes`, FK/unique indexes, and optional `?page=&limit=` pagination.
- **Testing & Seed Data:**
  - Run unit tests: `cd backend && npm test` (**7 / 7** tests passing in `backend/tests/sis.test.js`).
  - Run frontend build: `cd frontend && npm run build`.
  - Seed sample data: `cd backend && node src/seeders/seedSisData.js` (accounts: `ADMIN_HIT_001`, `REG_CENTRAL_001`, `REG_HIT_001`, `FAC_HIT_001`, `STU_HIT_001`; password: `Password@123`).
