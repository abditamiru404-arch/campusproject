# Student Information System (SIS) — MVP Completion Plan

## Overview
This plan prioritizes P0 and P1 findings from the gap analysis and consistency audit, providing a controlled implementation roadmap for the existing SIS monorepo. **Do not rewrite working modules; preserve existing functionality while fixing gaps, inconsistencies, and security risks.**

## Implementation Priority Order

### Phase 1: P0 — Critical (Fix runtime crashes, security vulnerabilities, database integrity)

#### P0-1: Fix enrollmentService.js Model Imports (CRITICAL — Runtime Crash)
- **File**: `backend/src/services/enrollmentService.js:1-9`
- **Problem**: Imports from `../models/index.js` reference `ClassSection`, `AcademicTerm`, `Course` (Phase1 types) that don't exist in the main model set used by `src/model/index.js`
- **Impact**: ReferenceError at runtime when any enrollment service function is called
- **Correction**: 
  - Option A: Update `../models/index.js` to export the needed models (ClassSection, AcademicTerm, Course) with proper associations
  - Option B: Refactor `enrollmentService.js` to import from `../model/index.js` (the active model set) instead
  - **Recommended**: Use `src/model/index.js` models since that's what the rest of the codebase uses; update imports and association references
- **Dependencies**: None — uses existing Sequelize, sequelize, lifecyclePolicy patterns already in the file
- **Test**: Run `enrollStudentInSection` or `updateOrDropEnrollment` after fix; verify no ReferenceError

#### P0-2: Add College Registrar Semester Activation (Hierarchy Enforcement)
- **File**: `backend/routes/semesterRoutes.js:20` and `backend/controllers/semesterController.js:52-71`
- **Problem**: `activateSemester` route has `authMiddleware, adminMiddleware` only — College Registrar cannot activate semesters per the university hierarchy (Administrator → Central Registrar → College Registrar → Department Head → Faculty → Student)
- **Impact**: College Registrar cannot perform core academic term governance
- **Correction**: Modify `requireCollegeScope` middleware or `activateSemester` to also check `isCollegeRegistrar`:
  ```javascript
  // In semesterRoutes.js router.patch("/:id/activate", authMiddleware, requireCollegeScope, activateSemester);
  // Or in semesterController.activateSemester, add: if (!isCentralRegistrar(user) && !isCollegeRegistrar(user)) return 403
  ```
- **Dependencies**: `scopeMiddleware.js` already has `isCentralRegistrar()` and `isCollegeRegistrar()` helpers
- **Test**: Login as College Registrar; `POST /api/semesters/:id/activate` should succeed; verify other semesters deactivate

#### P0-3: Add college_id DB Filtering in Academic Queries (Data Access Security)
- **Files**: Multiple — `enrollmentController.js:getMyEnrollments`, `sectionController.js:getSections`, `subjectController.js:getAllSubjects`, etc.
- **Problem**: No `college_id` filtering at DB level; frontend + middleware restrictions insufficient per the task requirements
- **Impact**: College Registrar could potentially access data from other colleges by manipulating frontend or API calls
- **Correction**: Resolve college scope from authenticated user and add `where: { college_id }` or equivalent filter in all academic query models/controllers:
  ```javascript
  // In enrollmentController.getMyEnrollments:
  const resolvedCollegeId = resolveCollegeScope(req.user);
  const student = await Student.findOne({ 
    where: { user_id: req.user.uid, ...(resolvedCollegeId ? { college_id: resolvedCollegeId } : {} ) }, 
    ... 
  });
  // Similar in section queries, subject queries, etc.
  ```
  Actually, need to be more careful — Students belong to Departments which belong to Colleges. The filtering should be:
  - Admin/Central Registrar: no college filter (university-wide)
  - College Registrar: filter by `user.college_id`
  - Faculty: filter by `faculty.course_id` → Department → College (or via `resolveCollegeScope`)
  - Student: filter by `student.department.college_id`
- **Dependencies**: `scopeMiddleware.js` `resolveCollegeScope()` function already exists
- **Test**: Login as College Registrar (HIT); enroll in section → should only show HIT sections; login as Central Registrar → all sections visible

### Phase 2: P1 — Essential MVP (Missing business rules, incomplete workflows)

#### P1-1: Expose SGPA/CGPA Calculation via API
- **File**: Create `GET /api/results/cgpa` endpoint; add service method
- **Files involved**:
  - `backend/policies/lifecyclePolicy.js:177-212` — `evaluateRetakeGpaPolicy()` already exists
  - `backend/controllers/resultController.js` — or create new result analytics controller
  - `backend/models/SemesterResult.js` — already has `semester_gpa`, `cumulative_gpa` fields
  - `backend/routes/resultRoutes.js` — add new route
- **Correction**:
  1. Create `getCGPA` service method that calls `evaluateRetakeGpaPolicy()` with student's enrollment history
  2. Add `GET /api/results/cgpa?student_id=` route + controller method
  3. Frontend: `AcademicTranscriptStudent.jsx` or new page displays computed CGPA
- **Dependencies**: `lifecyclePolicy.evaluateRetakeGpaPolicy()` logic; `TermAcademicSummary` model has stored GPA but not computed across all attempts
- **Test**: Login as Student; `GET /api/results/cgpa` returns `{cumulativeGpa, countedCourses, attemptedCredits, earnedCredits}`; verify with known enrollment data

#### P1-2: Add Marks Score Boundary Validation
- **File**: `backend/controllers/marksController.js:bulk-enter-marks`; `backend/policies/lifecyclePolicy.js:158-169`
- **Problem**: `assertScoreInBounds` policy exists but not called in mark-entry paths; frontend has `max={selectedComponent?.max_marks || 100}` but backend should also validate
- **Impact**: Students could potentially submit marks beyond max_score via API manipulation
- **Correction**: In `marksController.bulk-enter-marks`, add validation loop:
  ```javascript
  const maxMarks = components.find(c => c.component_id === data.component_id)?.max_marks || 100;
  payload.forEach(mark => {
    if (mark.marks_obtained > maxMarks || mark.marks_obtained < 0) {
      throw new LifecycleError("Score out of range", 400, "SCORE_OUT_OF_RANGE");
    }
  });
  ```
- **Dependencies**: `lifecyclePolicy.assertScoreInBounds()` already exists; `EnterExamMarksFaculty.jsx` already passes `max_marks` from component
- **Test**: Enter score > max_marks via API → 400 `SCORE_OUT_OF_RANGE`; enter valid score → 200

#### P1-3: Unify Prerequisite Checking (Service vs Controller)
- **Files**: `backend/controllers/enrollmentController.js:96-115` vs `backend/services/enrollmentService.js:63-85`
- **Problem**: Both have prerequisite checking logic but may differ; service layer not used by enrollmentController flow
- **Impact**: Inconsistent prerequisite validation depending on code path
- **Correction**: 
  1. Extract prerequisite check into shared function in `lifecyclePolicy.js` or a new `prerequisitePolicy.js`
  2. Have both `enrollmentController` and `enrollmentService` call the shared function
  3. Or: Remove inline check from controller and call `enrollStudentInSection` from `enrollmentService` instead
- **Dependencies**: `lifecyclePolicy.js` already has domain knowledge; service already checks prerequisites
- **Test**: Enroll student with missing prerequisite → 422 `PREREQ_NOT_MET` regardless of code path used

#### P1-4: Fix Registrar Semester Activation (Already in P0-2, listed again for emphasis)
- See P0-2 above — this is both P0 (hierarchy enforcement) and P1 (essential workflow)

#### P1-4: Mark Score Range Validation (Already in P1-2, listed again for emphasis)
- See P1-2 above

### Phase 3: P2 — Important (Usability, consistency, maintainability)

#### P2-1: Consolidate Model Sets (src/model/ vs src/models/)
- **Files**: `backend/src/model/` (41 files) + `backend/src/models/` (16 files)
- **Problem**: Duplicate model definitions causing confusion; `enrollmentService.js` imports from wrong set
- **Impact**: Maintenance overhead; potential for divergence; `enrollmentService` ReferenceError
- **Correction**:
  1. Choose `src/model/` as canonical (it's the one used by `app.js`, has 41 files vs 16)
  2. Move needed models from `src/models/` into `src/model/` (AcademicTerm, ClassSection, Course with prerequisite fields)
  2. Update `src/models/index.js` to export moved models (or keep `src/models/index.js` for backward compat)
  3. Update all imports: `../models/` → `../model/` throughout backend (services, controllers, routes, middlewares)
  3. Remove or deprecate `src/models/` directory
- **Dependencies**: All 37 route files, 37 controller files, 8 middleware files, 10 service files, 4 test files, seeders
- **Test**: After consolidation, run `npm test`; ensure no import errors; verify models load correctly

#### P2-2: Remove Duplicate `/reset-password` Route
- **File**: `backend/app.js:119-120`
- **Problem**: Both `/reset-password` and `/api/reset-password` mount `passwordResetRoutes` — duplicate endpoint
- **Impact**: Minor (both work); confusion about which URL to use
- **Correction**: Remove one; keep `/api/password-reset` (more RESTful) or `/reset-password` (matches frontend pages)
  - Frontend has `/reset-password` in routes and `/reset-password` + `/api/reset-password` in LoginPage/RegisterPage
  - **Recommendation**: Keep `/api/password-reset` (backend) and update frontend to match, OR keep `/reset-password` and remove `/api/reset-password`
- **Test**: Both URLs work; only one exists after fix

#### P2-3: Apply `verifyTeacherSectionAccess` Middleware Broadly
- **File**: `backend/middleware/scopeMiddleware.js:201-244`; multiple route files
- **Problem**: Middleware exists but not used in all section-related routes; any faculty could potentially access sections they're not assigned to
- **Impact**: Security bypass — faculty accesses sections outside their assigned scope
- **Correction**: Apply `verifyTeacherSectionAccess({ CourseSection, Semester, Subject, Faculty })` to:
  - All `sectionRoutes` GET/POST endpoints
  - All `facultyRoutes` related to sections
  - Any route that takes `sectionId` parameter
- **Dependencies**: Middleware already has full logic (fetches section + faculty + asserts active term + checks faculty assignment)
- **Test**: Login as faculty not assigned to section → `GET /api/sections/:sectionId` → 403; login as assigned faculty → 200

#### P2-4: API Response Format Consistency
- **Files**: All 37 controllers
- **Problem**: Mixed response formats: `{success:true,data:...}`, `{message:...}`, raw data, `{success:false,code:...,message:...}`
- **Impact**: Frontend has to handle multiple response shapes; increases bug risk
- **Correction**: 
  1. Choose canonical format: `{success, code, message, data}`
  2. Create ESLint rule or codemod to update all controllers
  3. Update frontend `api` interceptor or utility functions to expect consistent format
  4. Start with P0/P1 controllers (enrollment, semester, section, auth, marks) then expand
- **Test**: Parse 20 random API responses; all follow `{success, code, message, data}` pattern

#### P2-5: Credit Limit Constant in Single Location
- **Files**: `backend/controllers/enrollmentController.js:13` + `frontend/src/Pages/Student/CourseRegistrationStudent.jsx:8`
- **Problem**: `MAX_SEMESTER_CREDITS = 21` defined in both backend and frontend
- **Impact**: If change needed, must update both; frontend could become out of sync
- **Correction**: 
  1. Keep constant in backend only
  2. Frontend derives from API or imports from shared config
  2. Or: Remove from frontend and fetch from `/api/semesters` or a new `/api/config` endpoint
- **Test**: Change `MAX_SEMESTER_CREDITS` to 22 in backend only; frontend still shows 21/21 but API rejects >21 — or update both simultaneously

### Phase 4: P3 — Future (Beyond MVP Scope)

- Alumni tracking, job placement integration
- Advanced analytics dashboards (charts, graphs beyond GPA text)
- Mobile responsive refinements
- i18n/l10n for non-English locale support
- LMS integration (Canvas, Moodle)
- Chat/bot support system
- Donor/financial alumni module

## Controlled Implementation Roadmap

### Week 1-2: P0 Critical Fixes
- [ ] Fix `enrollmentService.js` model imports (P0-1)
- [ ] Add College Registrar semester activation (P0-2)
- [ ] Add college_id filtering in key academic queries (P0-3)
- [ ] Test all three fixes; run existing `npm test`

### Week 3-4: P1 Essential MVP
- [ ] Expose `GET /api/results/cgpa` endpoint (P1-1)
- [ ] Add marks score boundary validation in bulk-enter-marks (P1-2)
- [ ] Unify prerequisite checking between controller/service (P1-3)
- [ ] Test all three fixes; integrate with frontend pages

### Week 5-6: P2 Consistency & Maintenance
- [ ] Consolidate model sets (src/model/ canonical) (P2-1)
- [ ] Remove duplicate `/reset-password` route (P2-2)
- [ ] Apply `verifyTeacherSectionAccess` broadly (P2-3)
- [ ] Standardize API response format (P2-4)
- [ ] Credit limit in single location (P2-5)
- [ ] Test and verify all changes

### Week 7: Integration & Sign-off
- [ ] Full integration test: student registration → marks entry → transcript → CGPA
- [ ] College Registrar scope tests (data isolation)
- [ ] Student self-access tests
- [ ] Document remaining issues in SIS_MVP_GAP_ANALYSIS.md
- [ ] Sign-off: MVP complete with known limitations documented

### Rollback Plan
- Each change is localized (single file or route)
- All modifications use `sequelize.transaction()` with rollback on error
- Existing migration system can revert DB changes
- Git can revert individual file changes if needed
- **Never** disable existing working features during fix

### Success Criteria (MVP Complete)
1. ✅ `enrollmentService.js` loads without ReferenceError
2. ✅ College Registrar can activate semesters (hierarchy enforced)
3. ✅ College Registrar cannot access other college's data (DB-level filtering)
4. ✅ Student SGPA/CGPA computable via `GET /api/results/cgpa`
5. ✅ Marks entry validates score ≤ max_marks (backend + frontend)
6. ✅ Prerequisite check consistent across all code paths
7. ✅ No duplicate model sets (canonical `src/model/`)
8. ✅ No duplicate API routes
9. ✅ Consistent API response format across core endpoints
10. ✅ All `npm test` tests pass

---
*This plan respects the existing architecture — no modules are rewritten unless fixing critical gaps. All changes preserve backward compatibility where possible and follow the existing patterns (Sequelize, Express, React Vite, Tailwind). Wait for approval before modifying source code.*