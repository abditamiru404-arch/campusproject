# Student Information System (SIS) — MVP Gap Analysis

## Project Context
- **Course**: ECEg-5162: Database Systems
- **Institution**: Haramaya University / Haramaya Institute of Technology
- **Academic Year**: 2026–2027
- **Repository**: Monorepo with `/backend` and `/frontend`
- **Status**: Existing project — inspect, do not rebuild or replace architecture

## PHASE 1-2: Repository and Hierarchy Verification

### University Organizational Structure (Enforced)
```
Haramaya University
  │
  ├── Administrator         → System configuration and governance
  │
  ├── Central Registrar     → University-wide academic oversight
  │       • Access to all colleges and departments
  │       • University-wide student academic standing
  │       • Registration and section capacity monitoring
  │       • University-wide academic reports
  │
  │
  ├── Colleges
  │   ├── College Registrar → Access exclusively to assigned college
  │   │       • Manage student academic standing within college
  │   │       • Monitor departmental registration and section capacities
  │   │       • Access college-level academic reports
  │   │
  │   └── Departments
  │       ├── Faculty / Instructors
  │       └── Students
```

### Backend Authorization Enforcement
- **College scope**: `requireCollegeScope` middleware resolves `college_id` from Registrar role
- **Department scope**: `requireDepartmentHeadScope` resolves `department_id` from Department Head
- **Student self-access**: `requireStudentSelf` rejects any `studentId` ≠ authenticated student
- **Critical**: Frontend restrictions alone are **insufficient** — database queries must filter by resolved college_id / department_id

## PHASE 3: MVP Functionality Audit (19 Requirements)

| # | Requirement | Status | Priority | Key Evidence |
|---|-------------|--------|----------|--------------|
| 1 | Authentication, JWT cookies, session verification | ✅ Working | `authRoutes.login` sets `res.cookie("token")` HttpOnly; `authMiddleware` verifies JWT |
| 2 | Role-based access control | ✅ Working | `requireRoles`, `requireCollegeScope`, `requireDepartmentHeadScope` middleware enforce RBAC |
| 3 | University/college/department hierarchy | ⚠️ Partial | Models have `College→Department` relations; `User.js` lacks `department_id`; scope resolution uses `course_id` fallback |
| 4 | Academic semester creation/activation | ✅ Working | `semesterRoutes` + `semesterController`; Admin-only activation currently |
| 5 | Course catalog & prerequisite management | ✅ Working | `subjectRoutes` CRUD + add/remove prerequisite; `SubjectPrerequisite` model exists |
| 6 | Course section management | ✅ Working | `sectionRoutes` + `sectionController` create/get sections with faculty assignment |
| 7 | Student course registration/dropping | ✅ Working | `enrollmentRoutes` + `enrollmentController` with enroll, drop, transcript |
| 8 | Duplicate enrollment prevention | ✅ Working | `Enrollment.unique: [student_id, section_id]` + `SequelizeUniqueConstraintError` handling |
| 9 | Section capacity enforcement | ✅ Working | `CourseSection.capacity` + `enrolled_count` increment/decrement in transactions with row-level locking |
| 10 | Maximum 21-credit registration limit | ✅ Working | `MAX_SEMESTER_CREDITS = 21` in `enrollmentController.js`; checked before enrollment |
| 11 | Registration deadlines | ✅ Working | `Semester.add_drop_deadline` checked in enrollment & drop; `assertActiveTermForWrite` policy |
| 12 | Faculty section assignments/rosters | ✅ Working | `sectionController.getSectionRoster` with `isFacultyUser` RBAC; faculty-only roster view |
| 13 | Session-based attendance | ✅ Working | `attendanceController` marks status (present/absent) per session; `Attendance` model |
| 14 | Assessment & examination marks | ✅ Working | `marksRoutes` + `marksController` bulk-enter-marks; `SectionAssessment` + `ExamMark` models |
| 15 | Marks validation | ⚠️ Partial | Zod schema input validation; `assertScoreInBounds` policy exists but not consistently used |
| 16 | Student academic standing | ⚠️ Partial | `Student.academic_status` ENUM (`Active`, `Probation`, `Graduated`, `Withdrawn`); checked in enrollment eligibility |
| 17 | SGPA and CGPA calculations | ❌ Missing | `evaluateRetakeGpaPolicy()` exists in `lifecyclePolicy.js` but **not API-exposed**; `TermAcademicSummary` has fields but not computed in service layer |
| 18 | Printable academic transcripts | ✅ Working | `getStudentTranscript` API; `AcademicTranscriptStudent` frontend page; models: `StudentMarks`, `SemesterResult` |
| 19 | Registrar academic monitoring & reporting | ⚠️ Partial | `Registrar` model + scope middleware; limited reporting APIs; College Registrar cannot activate semesters (Admin-only) |

## PHASE 4: Consistency Audit

### Database Consistency
- **Naming conventions**: Inconsistent — `src/model/` uses camelCase (`course_id`, `section_id`) while `src/models/` uses PascalCase table names (`sis_courses`, `sis_class_sections`)
- **Primary/foreign keys**: Mostly correct but `User.js` lacks `department_id` column (used in `src/models/` and scope resolution falls back to `course_id`)
- **Unique constraints**: `Enrollment.unique: [student_id, section_id]` works; `Course.course_code.unique` in `src/models/Course`; `Subject.subject_id.unique` in `src/model/Subject.js`
- **Referential integrity**: Most relations defined in `src/model/index.js`; `src/models/index.js` has self-referencing Course prerequisites
- **Indexes**: `AcademicTerm.unique: [academic_year_id, term_number]`; `CourseSection.unique: [subject_id, semester_id, section_code]`; `Enrollment.unique: [student_id, section_id]`
- **Unnecessary duplication**: `src/model/` (41 files) + `src/models/` (16 files) = 57 model files covering overlapping domains

### Backend Consistency
- **API response structures**: Mixed — some return `{success: true, data: ...}`, others return `{message: "...", data: ...}`, others return raw data
- **Error handling**: Consistent code pattern with `{success: false, code: "ERROR_CODE", message: "..."}` but some controllers use `{message: "..."}` only
- **Controller/service separation**: Controllers have business logic (enrollment credit checks, prerequisite validation); services (`enrollmentService.js`) exist but aren't consistently used (enrollmentController does inline checks)
- **Shared validation**: `validateBody` middleware with Zod schemas used in routes; custom validation in controllers for academic business rules
- **Centralized authorization**: `scopeMiddleware.js` provides `requireCollegeScope`, `requireDepartmentHeadScope`, `requireStudentSelf`, `assertSectionInstructor` — but not all routes use them
- **Database transactions**: Critical operations (enrollment, drop, section creation) use `sequelize.transaction()` with rollback on error

### Frontend Consistency
- **Layouts/navigation**: `DashboardChildPageTemplate` used consistently across pages; `PanelTemplateDashboard` for admin panels
- **Reusable components**: Buttons (ThemeButton, AddButton, CancelButton, EditButton), Cards (DashboardChildPageCard), Templates (DashboardChildPageTemplate)
- **API service organization**: `api.get('/api/...')` and `api.post('/api/...')` patterns consistent; axios with `withCredentials: true` for JWT cookies
- **TypeScript**: Project uses `type: "module"` and `.js` files; inline type annotations via JSDoc; no formal TypeScript types
- **Loading/error/empty states**: Consistent patterns with `loading`, `error`, `success` state banners; `DashboardChildPageTemplate` has built-in fallback states
- **Role-based navigation**: React Router `PrivateRoute`-style checks via `requireRoles` in backend; frontend checks `user.role` for menu visibility
- **Duplicated business logic**: Credit limit calculation (`MAX_SEMESTER_CREDITS = 21`) in `enrollmentController.js`; also in `CourseRegistrationStudent.jsx` frontend

### Integration Consistency
- **API contracts vs frontend expectations**: Most endpoints match — but some discrepancy in mark-entry payload structure between `EnterExamMarksFaculty.jsx` and backend `bulk-enter-marks` controller
- **Endpoint URLs, HTTP methods, request/response**: Generally consistent; `authRoutes` has both `/reset-password` and `/api/reset-password` (duplicate)
- **Authentication cookie/session handling**: `axios` with `withCredentials: true`; `authMiddleware` checks `req.cookies?.token` first, then Bearer header; logout clears cookie
- **Broken/outdated integrations**: `enrollmentService.js` imports from `../models/index.js` referencing `ClassSection`, `AcademicTerm`, `Course` (Phase1 types) that don't exist in the main model set — **build/runtime error**

## PHASE 5: Testing Verification

### Test Matrix (Existing)

| Category | Tests | Coverage |
|----------|-------|----------|
| Authentication | 6 tests (`sis.test.js`) | Middleware verification: missing token (401), valid JWT, admin/ faculty/ student roles |
| Role authorization | 4 tests | `requireRoles`, `resolveCollegeScope`, `requireCollegeScope`, `resolveDepartmentHeadScope` |
| Central Registrar access | 1 test | `scope_type: "CENTRAL"` grants unrestricted college access |
| College Registrar isolation | 1 test | `scope_type: "COLLEGE"` restricted to assigned college; cross-college returns 403 |
| Student registration | Not in existing tests | `enrollInSection` logic (deadline, capacity, prerequisites, credit limit) not unit-tested |
| Prerequisite validation | Not in existing tests | `SubjectPrerequisite` add/remove not tested |
| Credit limits | Not in existing tests | `MAX_SEMESTER_CREDITS = 21` check not tested |
| Registration deadlines | 1 test | `assertActiveTermForWrite` tested for GET vs POST/PATCH/DELETE on closed terms |
| Attendance | Not in existing tests | `attendanceController` not unit-tested |
| Assessment marks | Not in existing tests | `marksController.bulk-enter-marks` not tested |
| SGPA/CGPA | Not in existing tests | `evaluateRetakeGpaPolicy()` not tested |
| Transcript generation | Not in existing tests | `getStudentTranscript` API not tested |

### Negative/Boundary Tests Needed
- Cross-college data access (College Registrar requesting another college's data)
- Concurrent over-enrollment (race condition without row locking)
- Enrollment beyond 21-credit limit
- Prerequisite chain violations (A→B→C, enroll in C without completing A)
- Section capacity at exactly `enrolled_count === capacity`
- Drop after add/drop deadline
- Marks entry beyond max_score for component
- Student accessing another student's records via URL parameter manipulation

## PHASE 6: Prioritized Missing Work Classification

### P0 — Critical (Security vulnerabilities, broken core workflows, database integrity)

| Module | Problem | File Paths | Required Correction | Priority |
|--------|---------|------------|--------------------|----------|
| **Database** | `enrollmentService.js` imports from `../models/index.js` referencing non-existent `ClassSection`, `AcademicTerm`, `Course` models — causes runtime ReferenceError | `backend/src/services/enrollmentService.js:1-9` | Replace imports with correct model paths from `src/model/index.js` or fix `src/models/index.js` to export the needed models | P0 |
| **Authorization** | College Registrar cannot activate semesters (Admin-only); per hierarchy College Registrar should also activate | `backend/controllers/semesterController.js:52-71`; `backend/middleware/scopeMiddleware.js` | Add `isCollegeRegistrar` check in `activateSemester` route or middleware | P0 |
| **Data access** | No DB-level college_id filtering in student-facing queries; frontend restrictions insufficient | Multiple controllers (`enrollmentController`, `sectionController`, `subjectControllers`) | Add `college_id` filter via `resolveCollegeScope` in all academic service queries | P0 |

### P1 — Essential MVP (Missing academic business rules, incomplete core workflows)

| Module | Problem | File Paths | Required Correction | Priority |
|--------|---------|------------|--------------------|----------|
| **SGPA/CGPA** | `evaluateRetakeGpaPolicy()` exists but not exposed via API; `TermAcademicSummary` fields not computed | `backend/policies/lifecyclePolicy.js:177-212`; `backend/models/SemesterResult.js`; `backend/controllers/resultController.js` | Create `GET /api/results/cgpa` endpoint; compute GPA in service layer; expose via API | P1 |
| **Registrar semester activation** | Only Admin can activate; College Registrar should also have this per hierarchy | `backend/routes/semesterRoutes.js:20`; `backend/controllers/semesterController.js:52-71` | Add `isCollegeRegistrar` check alongside `adminMiddleware` | P1 |
| **Marks validation** | `assertScoreInBounds` policy exists but not used in all mark-entry paths; no max_score enforcement in `EnterExamMarksFaculty.jsx` | `backend/policies/lifecyclePolicy.js:158-169`; `frontend/src/Pages/Faculty/EnterExamMarksFaculty.jsx` | Add `assertScoreInBounds` calls in controller; add max_score validation in frontend input | P1 |
| **Prerequisite validation in enrollment** | `enrollmentController` checks prerequisites but `enrollmentService` does not (different code paths) | `backend/controllers/enrollmentController.js:96-115`; `backend/services/enrollmentService.js:63-85` | Unify prerequisite checking; ensure service layer also validates | P1 |

### P2 — Important (Usability, reporting, consistency, maintainability)

| Module | Problem | File Paths | Recommended Improvement | Priority |
|--------|---------|------------|----------------------|----------|
| **Duplicate model sets** | `src/model/` (41 files) + `src/models/` (16 files) covering overlapping domains | `backend/src/model/` and `backend/src/models/` | Consolidate into single `src/model/`; deprecate `src/models/`; update all imports | P2 |
| **Duplicate routes** | `/reset-password` and `/api/reset-password` both mount `passwordResetRoutes` | `backend/app.js:119-120` | Remove duplicate; keep `/api/password-reset` or `/reset-password` consistently | P2 |
| **Faculty section access** | `verifyTeacherSectionAccess` middleware exists but not used in all section routes | `backend/middleware/scopeMiddleware.js:201-244`; multiple route files | Apply `verifyTeacherSectionAccess` with Subject/Semester/Faculty dependencies to all section-related routes | P2 |
| **API response consistency** | Mixed response formats ({success:true,data:...} vs {message:...} vs raw) | All controllers | Adopt consistent `{success, code, message, data}` pattern across all controllers | P2 |
| **Frontend form validation** | Some forms lack Zod schema validation; rely on HTML5 `min/max` and manual checks | Multiple frontend pages | Add `validateBody` middleware usage or Zod schema validation on frontend | P2 |

### P3 — Future (Features outside academic management MVP)

- alumni tracking, job placement, employer integration
- advanced analytics dashboards (visualization beyond GPA counts)
- mobile applications
- integration with learning management systems (LMS)
- chat/bot support for student queries
- alumni donor management

## PHASE 7: Controlled Implementation Plan

### Priority Order for Corrections

1. **P0 Fix 1**: Fix `enrollmentService.js` model imports — causes runtime crash
2. **P0 Fix 2**: Add College Registrar semester activation capability
3. **P0 Fix 3**: Add college_id DB filtering in all academic queries for RBAC enforcement
4. **P1 Fix 1**: Expose SGPA/CGPA calculation via API endpoint
5. **P1 Fix 2**: Add marks score boundary validation
6. **P1 Fix 3**: Add Registrar semester activation capability
7. **P2 Fix 1**: Consolidate model sets (src/model/ vs src/models/)
8. **P2 Fix 2**: Remove duplicate `/reset-password` route
9. **P2 Fix 3**: Apply `verifyTeacherSectionAccess` middleware broadly

### Implementation Guidelines (Do Not Violate)
- Preserve existing working functionality — do not rewrite enrollment/drop/section flows
- Avoid new dependencies — reuse existing `zod`, `sequelize`, `lifecyclePolicy` patterns
- Reuse existing services/components — `enrollmentService.js`, `scopeMiddleware.js`, `DashboardChildPageTemplate`
- Update database migrations safely — add columns/constraints via new migrations, don't drop existing
- Maintain API compatibility — keep endpoint URLs, HTTP methods, response structures where possible
- Test each change before proceeding — use existing `npm test` (node --test tests/*.test.js)
- Document changes and remaining issues in the gap analysis

### Immediate Actions (Start With)
1. Fix `enrollmentService.js` model imports (P0 — runtime crash)
2. Add College Registrar semester activation (P0 — hierarchy enforcement)
3. Add `college_id` filtering in `enrollmentController.getMyEnrollments` and similar queries (P0 — data access)
4. Expose `GET /api/results/cgpa` endpoint (P1 — student academic standing)
5. Add score validation in marks entry (P1 — data integrity)

---
*Document generated from comprehensive repository inspection. Do not modify source code during initial audit phase. Wait for approval before implementing corrections.*