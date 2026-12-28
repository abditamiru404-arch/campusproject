# Student Information System (SIS) — Consistency Audit

## Database Consistency

### Naming Conventions
- **Inconsistent across model sets**: `src/model/` (41 files) uses camelCase column names (`user_id`, `college_id`, `course_id`) with `tableName: "users"` etc.
- **`src/models/`** (16 files) uses PascalCase table names (`sis_courses`, `sis_class_sections`, `sis_academic_terms`) with snake_case column names in some places
- **Recommendation**: Consolidate into single model set; keep `src/model/` as primary since it's the one used by `app.js` imports

### Primary and Foreign Keys
- **Correct**: `Enrollment.unique: [student_id, section_id]` prevents duplicate enrollments
- **Correct**: `CourseSection.unique: [subject_id, semester_id, section_code]` ensures one section per subject/semester/code
- **Correct**: `AcademicTerm.unique: [academic_year_id, term_number]` and ` [academic_year_id, term_name]`
- **Issue**: `User.js` lacks `department_id` column — `src/models/Student.js` has it, and `scopeMiddleware.js` falls back to `course_id` for Department Head resolution
- **Issue**: `Faculty.js` has `course_id` but `User.js` has no `course_id` column; `College.js` has `dean_faculty_id` pointing to `Faculty.faculty_id`

### Unique Constraints
- **Enrollment**: `unique: [student_id, section_id]` ✅
- **CourseSection**: `unique: [subject_id, semester_id, section_code]` ✅
- **AcademicTerm**: `unique: [academic_year_id, term_number]` and ` [academic_year_id, term_name]` ✅
- **Subject**: `subject_id: { type: DataTypes.STRING, unique: true }` in `src/model/Subject.js` ✅
- **Course in `src/models/`**: `course_code: { unique: true }` ✅
- **College**: `college_code: { unique: true }` and `college_name: { unique: true }` ✅
- **Department**: `department_code: { unique: true }` and `department_name: { unique: true }` ✅
- **User**: `username: { unique: true }` ✅
- **Faculty**: `faculty_id: { unique: true }` ✅
- **Registrar**: `email: { unique: true }` ✅

### Referential Integrity
- **Defined in `src/model/index.js`** basic relationships: Role↔User, Department↔Course, Course↔Student, etc.
- **Defined in `src/models/index.js`** additional: Course↔Course (prerequisite), AcademicYear↔AcademicTerm, Student↔Enrollment, etc.
- **Missing**: `User.department_id` referenced by `src/models/Student.department_id` and `scopeMiddleware.js` fallback
- **Potential issue**: `College.dean_faculty_id` → `Faculty.faculty_id`; if Dean Faculty is deleted, cascade behavior not defined (default: RESTRICT in `College.hasMany(Department)`)

### Indexes
- **AcademicTerm**: `{ fields: ["academic_year_id", "is_active"] }` + `unique: [academic_year_id, term_number]` + ` [academic_year_id, term_name]` ✅
- **CourseSection**: `{ fields: ["term_id", "course_id"] }` + `{ unique: true, fields: ["course_id", "term_id", "section_code"] }` ✅
- **Enrollment**: `{ fields: ["student_id"] }`, `{ fields: ["section_id"] }`, `{ fields: ["enrollment_status"] }`, `{ unique: true, fields: ["student_id", "section_id"] }` ✅
- **Course in `src/models/`**: `{ fields: ["department_id"] }`, `{ unique: true, fields: ["course_code"] }` ✅
- **Missing**: No index on `Faculty.department_id` for department-head queries; no index on `Student.department_id` (if column existed)

### Unnecessary Duplication
- **Two parallel model sets**: `src/model/` (41 files) + `src/models/` (16 files) = 57 model files
- Both cover: User, Role, College, Department, Course, Student, Faculty, Enrollment, Subject, Semester/AcademicTerm
- `enrollmentService.js` imports from `../models/index.js` (Phase1 types) while main code uses `src/model/index.js` — **active conflict**
- **Recommendation**: Keep `src/model/` as canonical; deprecate `src/models/` or merge contents

## Backend Consistency

### API Response Structures
| Pattern | Count | Examples |
|---------|-------|--------|
| `{success: true, data: ...}` | Most common | `enrollmentController.getMyEnrollments`, `sectionController.getSections` |
| `{success: true, message: "...", data: ...}` | Common | `sectionController.createSection` |
| `{success: false, code: "ERROR", message: "..."}` | RBAC errors | `scopeMiddleware` returns |
| `{message: "..."}` | Legacy/reduced | `subjectController.createSubject` (old style) |
| Raw data (no wrapper) | Some endpoints | `authRoutes.getMe`, `semesterController.getSemesters` |

**Recommendation**: Adopt consistent `{success, code, message, data}` pattern across ALL controllers.

### Error Handling
- **Consistent code pattern**: `{success: false, code: "ERROR_CODE", message: "..."}` for RBAC/lifecycle errors
- **Some controllers**: `{message: "..."}` only (no `success`/`code`) — e.g., `subjectController.updateSubjectById`, `deleteSubjectById`
- **Some controllers**: `console.error(...)` + `500` with `{success: false, message: "Internal server error"}` 
- **Missing**: Standardized error response format across all 37 controllers

**Recommendation**: Create an error-handling utility or ESLint rule to enforce consistent format.

### Controller/Service Separation
- **Controllers have business logic**: `enrollmentController` has credit limit checks, prerequisite validation, deadline checks (200+ lines)
- **Services exist but not consistently used**: `enrollmentService.js` has `enrollStudentInSection` and `updateOrDropEnrollment` with lifecycle policy integration
- **Partial overlap**: Enrollment duplicate check in both controller (SequelizeUniqueConstraintError) and service (separate `Enrollment.findOne` for duplicate)
- **Recommendation**: Move core business logic to services; controllers should call service methods and return their results

### Shared Validation Patterns
- **`validateBody` middleware** with Zod schemas used in: enrollmentRoutes, semesterRoutes, sectionRoutes, subjectRoutes
- **Custom controller validation**: Credit limit checks, prerequisite checks, deadline checks in `enrollmentController.js`
- **`lifecyclePolicy.js`** exported helpers: `assertTermAllowsMutation`, `assertStudentEligibleToEnroll`, `assertScoreInBounds`, `assertAssessmentWeightValid`
- **Inconsistency**: `assertScoreInBounds` exists but not called in all mark-entry paths; `assertAssessmentWeightValid` not used in any controller

**Recommendation**: Use `lifecyclePolicy` helpers consistently; add `assertScoreInBounds` calls in mark-entry controllers.

### Centralized Authorization
- **`scopeMiddleware.js` provides**: `isCentralRegistrar`, `isCollegeRegistrar`, `isDepartmentHead`, `isFacultyUser`, `requireRoles`, `requireCollegeScope`, `requireDepartmentHeadScope`, `requireStudentSelf`, `assertSectionInstructor`, `resolveCollegeScope`, `resolveDepartmentScope`
- **Not all routes use them**: Some routes have no RBAC checks at all (e.g., some subject routes use `adminMiddleware` only)
- **College Registrar scope**: `resolveCollegeScope` correctly restricts to assigned college_id; but some controllers don't pass `college_id` from user profile
- **Department Head scope**: `resolveDepartmentScope` uses `head_department_id` or `department_id` or `course_id` fallback

**Recommendation**: Audit all 37 route files to ensure appropriate scope middleware is applied.

### Database Transactions
- **Critical operations** use `sequelize.transaction()` with rollback: enrollment, drop, section creation, semester activation
- **Read operations** generally no transactions: `getMyEnrollments`, `getSections`, `getSemesters` — acceptable
- **Partial transactions**: Some controllers begin transaction but rollback on specific errors only
- **Missing**: Transaction on transcript generation (`getStudentTranscript` uses `Promise.all` without transaction — acceptable for read)

**Recommendation**: Keep current pattern — transactions only for write operations that modify shared data.

### Error Logging
- **Pattern**: `console.error("FunctionName Error:", error)` in most controllers
- **Some**: `console.error("Error creating subject:", error)` — generic
- **Missing**: Structured error logging (winston, morgan); `morgan` is configured in `app.js` but only for HTTP requests, not API error logging

## Frontend Consistency

### Layouts and Navigation
- **`DashboardChildPageTemplate`** used consistently across 50+ student/faculty pages
- **`PanelTemplateDashboard`** used for admin panels (41 admin pages)
- **`ManageUserTemplateAdmin`** for user management pages
- **Inconsistency**: `Classroom.jsx`, `ViewTimeTable.jsx`, `NotAvailablePage.jsx` don't use these templates — custom layouts
- **Responsive**: `grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3/md/4` patterns consistent

### Reusable Components
- **Buttons**: `ThemeButton`, `AddButton`, `CancelButton`, `EditButton`, `PlusCircle` (from lucide-react)
- **Cards**: `DashboardChildPageCard`, `DashboardChildPageTemplate` (wrapper with header, form, success message)
- **Templates**: `DashboardChildPageTemplate` has built-in loading/error/success states, breadcrumb, sidebar toggle
- **Icons**: `lucide-react` set: BookOpen, Calendar, BarChart2, Award, GraduationCap, ShieldCheck, User, Shield, X, CheckCircle, Trash2, Book, Map, Globe, Settings, etc.
- **Consistency**: All use `className="w-4 h-4 ..."` and `text-`/`bg-` utility classes

### API Service Organization
- **`api/axios.js`**: `baseURL` from `VITE_API_BASE_URL`; `withCredentials: true` for JWT cookies
- **Import pattern**: `import api from "../../api/axios"` in all pages
- **GET/POST patterns**: `api.get('/api/...')` and `api.post('/api/...')` consistent
- **Error handling**: `try/catch` with `err.response?.data?.message || "Failed to..."` consistent
- **Inconsistency**: Some pages use `.then().catch()` (e.g., `ManageSubjectsAdmin.jsx`); others use `async/await` — both work but inconsistent

### Type Consistency
- **Project uses** `type: "module"` and `.js` files (no formal TypeScript)
- **Inline JSDoc types** in some files (e.g., `EnterExamMarksFaculty.jsx` has state type annotations)
- **No TypeScript errors** since project isn't configured for TS
- **Recommendation**: If adding types, convert `api.js` type declarations; otherwise maintain JSDoc patterns

### Loading, Empty, Error, Success States
- **Consistent pattern** across pages: `if (loading) ...` `if (error) ...` `if (data === null/empty) ...` `if (success) ...`
- **`DashboardChildPageTemplate`** has built-in fallbacks:
  - Loading: spinner + "Loading..."
  - Error: banner withDismiss button
  - Empty: text message with retry/link
  - Success: card with message
- **Some pages** have custom empty states (e.g., `CourseRegistrationStudent.jsx` "No matching course sections found.")
- **Missing**: Some pages don't show error recovery (e.g., `AcademicTranscriptStudent.jsx` not checked)

### Role-Based Navigation
- **Frontend**: Checks `user.role` for menu visibility; `SidebarContext` toggles based on role
- **Backend**: `requireRoles` middleware enforces at API level
- **Inconsistency**: Some routes have no frontend role check but backend enforces; users could manually call API endpoints
- **Recommendation**: Ensure all API endpoints have backend RBAC; frontend checks are UI/UX only (defense in depth)

### Duplicated Business Logic
- **Credit limit `MAX_SEMESTER_CREDITS = 21`**: Defined in `enrollmentController.js:13` AND in `CourseRegistrationStudent.jsx:8`
- **Semester term enum** `["Fall", "Spring", "Summer"]`: Defined in `Semester.model.js` and used in `semesterController.js` and frontend forms
- **Department head RBAC**: `isFacultyUser` checks both `FACULTY_ALIASES` and `DEPARTMENT_HEAD_ALIASES` — used in `sectionController`, `departmentHeadRoutes`
- **Recommendation**: Keep constants in one place (backend) and import/frontend-if-needed; remove duplicate `MAX_SEMESTER_CREDITS` from frontend or derive from backend

### Integration Consistency

#### API Contracts vs Frontend Expectations
| Endpoint | Backend Response | Frontend Expectation | Status |
|----------|-----------------|--------------------|--------|
| `GET /api/students/me/overview` | `{success:true, student, enrollments, semesterResults}` | `StudentPanelDashboard` `overview?.student`, `?.enrollments`, `?.recent_grades` | ✅ Match |
| `GET /api/sections` | `{success:true, data: CourseSection[]}` | `CourseRegistrationStudent` `sections` | ✅ Match |
| `POST /api/enrollments` | `{success:true, data: Enrollment}` | `CourseRegistrationStudent` reloads data, shows toast | ✅ Match |
| `DELETE /api/enrollments/:id` | `{success:true, message: "Course dropped successfully"}` | `CourseRegistrationStudent` reloads data | ✅ Match |
| `GET /api/marks/subjects/:semester` | `{data: {subject_id, subject_name, credit, description, lecture_per_week}|[]}` | `EnterExamMarksFaculty.jsx` maps to `subjects` state | ✅ Match |
| `GET /api/marks/components/:subjectId` | Same structure | Sets `components` state | ✅ Match |
| `GET /api/marks/exams` | `{data: {exam_id, name}|[]}` | Sets `exams` state | ✅ Match |
| `GET /api/marks/students-by-exam/:examId` | `{data: students}` | Sets `students` table rows | ✅ Match |
| `POST /api/marks/bulk-enter-marks` | `{message: "...", data: insertedCount}` | Shows alert + `setResult` | ✅ Match |
| `GET /api/semesters` | `{success:true, data: Semester[]}` | `ManageSemestersAdmin` table | ✅ Match |
| `POST /api/semesters` | `{success:true, data: Semester}` | Refreshes table | ✅ Match |
| `PATCH /api/semesters/:id/activate` | `{success:true, message: "Semester activated"}` | Refreshes table, shows toast | ✅ Match |
| `GET /api/subjects` | `{success:true, subjects: Subject[]}` (from `ManageSubjectsAdmin` read) | Subject cards displayed | ⚠️ **Discrepancy**: `subjectRoutes.js` GET returns all subjects without pagination/metadata; `ManageSubjectsAdmin` expects `{subjects}` | ⚠️ |
| `GET /api/enrollments/my` | `{success:true, data: Enrollment[]}` | `CourseRegistrationStudent` `enrollments` | ✅ Match |

**Key Integrations Issues**:
1. `subjectRoutes.js` GET route: `authMiddleware, adminMiddleware` — returns `Subject.findAll({where:{course_id}})` in `subjectController.getAllSubjects` but route has `adminMiddleware` restricting to admins only, while frontend `ManageSubjectsAdmin` calls it publicly (no auth check in frontend, but backend restricts)
2. `GET /api/subjects/:subject_id/prerequisites` returns `{success:true, data: prereqs}` but `ManageSubjectsAdmin` expects `res.data?.data`

#### Authentication Cookie and Session Handling
- **`axios` config**: `withCredentials: true` — sends cookies with requests
- **`authMiddleware`**: Checks `req.cookies?.token` first; falls back to `Bearer` header
- **Login**: Sets `res.cookie("token", jwt..., { httpOnly: true, sameSite: "lax" })`
- **Logout**: `res.clearCookie("token")`
- **Session timeout**: 2 hours (`maxAge: 2 * 60 * 60 * 1000`)
- **Auto-logout**: Axios interceptor on 401 removes `localStorage.user/token` and redirects to `/LoginPage`
- **Issue**: Frontend `localStorage` cleanup but axios uses cookies — mixed storage mechanisms; should standardize on one

#### Broken/Outdated API Integrations
- `enrollmentService.js` imports from `../models/index.js` referencing `ClassSection`, `AcademicTerm`, `Course` (Phase1 types) — **CRITICAL**: will cause ReferenceError at runtime
- `/reset-password` and `/api/reset-password` both mount `passwordResetRoutes` — duplicate; one should be removed
- `subjectController.getAllSubjects` has `adminMiddleware` but frontend `ManageSubjectsAdmin` calls it without auth check (works in dev, security risk in production)
- `enrollService.js` not used by any route — `enrollmentController` has inline logic; service methods exist but are orphaned

## PHASE 5: Testing Matrix (Summary)

### P0 Test Scenarios (Must Pass)
1. Authentication: missing token → 401; invalid token → 403; valid token → 200 with user attached
2. College Registrar: assigned college can access own data; cross-college → 403 `FORBIDDEN_COLLEGE_SCOPE`
3. Student self-access: own student_id → 200; other student_id → 403 `FORBIDDEN_STUDENT_SCOPE`
4. Duplicate enrollment → 409 `DUPLICATE_ENROLLMENT`
5. Section full → 409 `SECTION_FULL`
6. Deadline passed → 422 `DEADLINE_PASSED`

### P1 Test Scenarios (Should Pass)
1. SGPA/CGPA calculation with various grade combinations
2. Marks entry beyond max_score → 400 `SCORE_OUT_OF_RANGE`
3. Prerequisite not met → 422 `PREREQ_NOT_MET`
4. Semester activation by College Registrar (not just Admin)
5. Department head can only view own department's sections/roster

### P2 Test Scenarios (Nice to Have)
1. Cross-column uniqueness constraints
2. Audit log entry on critical operations
3. Concurrent enrollment race condition (two simultaneous POST /api/enrollments)
4. Marks weight percentage totals ≤ 100%

### Integration Test Scenarios
1. Student registers for section → enrollment created → enrolled_count incremented → transcript shows course
2. Faculty enters marks → bulk-enter-marks → StudentMarks/SubjectResult created → transcript updated
3. Admin activates semester → other semesters deactivated → enrollment deadlines updated
4. College Registrar views college dashboard → only own college's students/sections visible

---
*Document generated from comprehensive repository inspection. Patterns observed across database, backend, frontend, and integration layers.*