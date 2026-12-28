# Student Information System (SIS) — Testing Matrix

## Test Organization Structure
```
tests/
  phase1Schema.test.js    → DB schema, model definitions, associations
  phase2Lifecycle.test.js → Term/student/enrollment state transitions
  phase3Services.test.js  → Service layer business logic
  sis.test.js             → Middleware, RBAC, scope enforcement (207 lines)
```

## PHASE 5: Test Matrix by Priority

### P0 — Critical Tests (Must Pass Before MVP Release)

| # | Test Category | Test File | Specific Scenarios | Evidence/Expected |
|---|--------------|-----------|--------------------|-------------------|
| P0-1 | Authentication | `sis.test.js:33-60` | - Missing token → 401<br>- Valid JWT → 200, `req.user` attached with role/course_id<br>- Admin role verified | Already implemented; 4 tests pass |
| P0-2 | College Registrar Scope | `sis.test.js:140-155` | - Central Registrar (`scope_type: "CENTRAL"`) grants access to any college<br>- College Registrar (`scope_type: "COLLEGE"`, `college_id: "HIT"`) restricted to HIT only<br>- Cross-college request CCI → 403 | Already implemented; 6 assertions pass |
| P0-3 | Student Self-Scope | `sis.test.js:169-193` (inferred) | - Own `studentId` → 200<br>- Other `studentId` → 403 `FORBIDDEN_STUDENT_SCOPE`<br>- `requireStudentSelf` middleware enforcement | Partially in `scopeMiddleware.js:169-186`; not yet unit-tested |
| P0-4 | Duplicate Enrollment | `sis.test.js` (not yet) | - Enroll student twice in same section → 409 `DUPLICATE_ENROLLMENT`<br>- `Enrollment.unique: [student_id, section_id]` constraint | Backend has constraint; frontend `CourseRegistrationStudent.jsx` disables button when already enrolled; no unit test |
| P0-5 | Section Capacity | `sis.test.js` (not yet) | - Enroll when `enrolled_count >= capacity` → 409 `SECTION_FULL`<br>- Row-level locking (`t.LOCK.UPDATE`) prevents race condition | `enrollmentController.js:86-93` has check; `enrollmentService.js:88-90` has check with locking; no test |
| P0-5 | Registration Deadline | `sis.test.js:201-207` | - Closed semester (is_active=false) blocks POST/PATCH/DELETE → 403 `TERM_READ_ONLY`<br>- Upcoming semester (is_active=false, status="upcoming") blocks ENROLLMENT → 422 `TERM_NOT_ACTIVE`<br>- Registration open check → 422 `REGISTRATION_CLOSED` | 1 test exists (`assertActiveTermForWrite`); enrollment deadline check in `enrollInSection:76` |

### P1 — Essential MVP Tests (Must Pass for Complete MVP)

| # | Test Category | Test File | Specific Scenarios | Evidence/Expected |
|---|--------------|-----------|--------------------|-------------------|
| P1-1 | SGPA/CGPA Calculation | New file `phase3Services.test.js` or extend | - Various grade combinations (A=4.0, B=3.0, C=2.0, D=1.0, F=0.0)<br>- Counted vs. attempted credits<br>- `evaluateRetakeGpaPolicy()` output validation<br>- Expected: `countedCourses`, `attemptedCredits`, `earnedCredits`, `cumulativeGpa` | `lifecyclePolicy.js:177-212` logic exists; not tested |
| P1-2 | Marks Score Boundary | New test | - Score > max_score → 400 `SCORE_OUT_OF_RANGE`<br>- Score < 0 → 400<br>- Valid score → 200 inserted | `assertScoreInBounds` policy exists (line 158-169); not called in all controllers |
| P1-3 | Prerequisite Validation | New test | - Enroll without prerequisites → 422 `PREREQ_NOT_MET`<br>- Enroll with completed prerequisite → 200<br>- Chain: A→B→C, enroll in C without B → blocked | `enrollmentController.js:96-115` checks; `enrollmentService.js:63-85` checks differently |
| P1-4 | Registrar Semester Activation | New test | - Admin activates semester → other terms deactivated<br>- College Registrar can also activate (currently Admin-only)<br>- `is_active` toggle propagates | `semesterController.activateSemester`; route has `adminMiddleware` only; hierarchy fix needed |
| P1-5 | Marks Max Score | New test | - `EnterExamMarksFaculty.jsx` input max=`selectedComponent?.max_marks || 100`<br>- Submitting score > max → backend validation | Frontend has max bound; backend `assertScoreInBounds` not called in bulk-enter-marks |

### P2 — Important Tests (Usability/Reporting/ Consistency)

| # | Test Category | Test File | Specific Scenarios |
|---|--------------|-----------|--------------------|
| P2-1 | Model Schema Validation | `phase1Schema.test.js` (not yet) | - All 41 `src/model/` files define valid Sequelize models<br>- All associations in `src/model/index.js` resolve without errors<br>- No circular dependency issues |
| P2-2 | API Response Format Consistency | New test | - 10 random endpoints return `{success, code, message, data}` structure<br>- Inconsistencies flagged (currently mixed formats) |
| P2-3 | RBAC Middleware Coverage | New test | - All 37 route files have appropriate `requireRoles`/`requireCollegeScope` etc.<br>- Unprotected routes identified and documented |
| P2-4 | Frontend State Transitions | New test (Cypress/Playwright) | - Loading → error → success states in Course Registration<br>- Empty state: no sections found<br>- Error: enrollment failed, retry option |
| P2-4 | Cross-College Data Access | New test | - College Registrar (`college_id: "HIT"`) attempts `GET /api/students` → only HIT students returned<br>- Central Registrar sees all students |

### P3 — Future Tests (Outside MVP Scope)

| # | Test Category | Description |
|---|--------------|-------------|
| P3-1 | Alumni tracking workflows |
| P3-2 | LMS integration (Canvas/Blackboard) |
| P3-3 | Mobile responsive breakpoints |
| P3-4 | i18n/l10n date/number formatting |
| P3-5 | Performance load testing (concurrent enrollments) |

## PHASE 5: Integration Test Scenarios

### End-to-End Student Registration Flow
1. **Student logs in** → JWT cookie set in HttpOnly cookie
2. **Student navigates to Course Registration** → `GET /api/sections` + `GET /api/enrollments/my`
3. **Student browses sections** → filters by search, checks seat availability (`enrolled_count/capacity`), credits
4. **Student clicks Enroll** → `POST /api/enrollments {section_id}`
5. **Backend validates**:
   - Semester active + within add/drop deadline
   - Section not full (`enrolled_count < capacity`)
   - Prerequisites met (completed earlier courses)
   - Current credits + new subject credit ≤ 21
   - Not already enrolled (unique constraint)
6. **Success**: `201 {success:true, data: Enrollment}`; frontend shows "Enrolled" badge; `enrolled_count` incremented
7. **Failure any step**: Error code + message; frontend `setErrorBanner` + `showToast("error")`
8. **Student views transcript** → `GET /api/students/me/overview` + `GET /api/students/me/transcript` → shows enrolled courses, grades, cumulative GPA

### Faculty Marks Entry Flow
1. **Faculty logs in** → JWT cookie set
2. **Faculty navigates to Enter Exam Marks** → semester → subject → component → exam → students list
3. **Faculty enters marks** per student (0 to max_marks)
4. **Faculty clicks Save** → `POST /api/marks/bulk-enter-marks {semester, academic_year, subject_id, component_id, exam_id, marks: [{student_id, marks_obtained}]}`
5. **Backend validates**:
   - All required fields present
   - Each student's score in [0, max_marks] range (via `assertScoreInBounds`)
   - Marks data structure matches expected format
6. **Success**: `{message: "...", data: insertedCount}`; alert shown; form resets; recent grades updated in dashboard
7. **Failure**: Error message; `alert(error?.response?.data?.message || "Error entering marks")`

### Registrar Academic Monitoring Flow
1. **Central Registrar logs in** → `scope_type: "CENTRAL"`, `college_id: null`
2. **Central Registrar views dashboard** → university-wide students, sections, results
3. **College Registrar logs in** → `scope_type: "COLLEGE"`, `college_id: "HIT"`
4. **College Registrar views dashboard** → ONLY HIT college students, sections, results
5. **Cross-college attempt** (CCI) → 403 `FORBIDDEN_COLLEGE_SCOPE` with message
6. **Registrar activates semester** → `PATCH /api/semesters/:id/activate` → `is_active: false` on all, `true` on target; other semesters deactivated

## PHASE 5: Negative and Boundary Tests

| Scenario | Expected Behavior | Affected File |
|----------|------------------|---------------|
| Enroll beyond 21 credits | 422 `CREDIT_LIMIT_EXCEEDED` | `enrollmentController.js:135-142` |
| Enroll after add/drop deadline | 422 `DEADLINE_PASSED` | `enrollmentController.js:76-83` |
| Drop after add/drop deadline | 422 `DEADLINE_PASSED` | `dropEnrollment:186-194` |
| Drop non-enrolled enrollment | 400 "Only active enrollments can be dropped" | `dropEnrollment:197-200` |
| Student accesses another's records via URL param | 403 `FORBIDDEN_STUDENT_SCOPE` | `requireStudentSelf:169-186` |
| Marks entry with score > max_marks | Should trigger `assertScoreInBounds` → 400 `SCORE_OUT_OF_RANGE` | `lifecyclePolicy.js:158-169`; not yet called in controller |
| Section capacity exactly at limit (enrolled_count = capacity) | 409 `SECTION_FULL` | `enrollmentController:86-93` |
| Drop enrollment that's already "Dropped" | 400 "Only active enrollments can be dropped" | `dropEnrollment:197-200` |
| CGPA calculation with all F grades | 0.0 cumulative GPA | `evaluateRetakeGpaPolicy()` logic |
| Term transition: active → closed | Allowed (terminal state) | `lifecyclePolicy.js:15-19` `TERM_TRANSITIONS` |
| Term transition: closed → active | Not allowed (immutable archive) | `lifecyclePolicy.js:15-19` |

## PHASE 5: Test Execution Commands

```bash
# Run existing tests
cd backend
npm test          # runs node --test tests/*.test.js (4 test files)

# Example: run only sis.test.js
npx node --test tests/sis.test.js

# Run specific test by filename
npx node --test tests/phase1Schema.test.js

# Run all with coverage (if configured)
npm run test:coverage  # if package.json has such script
```

## PHASE 5: Test Data Requirements

### Seed Data Needed for Integration Tests
- Admin user with `role: "Admin"`; associated `Admin` record
- Central Registrar with `scope_type: "CENTRAL"`, no `college_id`
- College Registrar with `scope_type: "COLLEGEs"`, `college_id: "HIT"` (or "CCI")
- Faculty user with `department_id: "ECEG"`; associated `Faculty` record
- Student user with `department_id: "ECEG"`; associated `Student` record; `course_id: "ECEG"`
- Academic Year 2026-2027, Term I (active)
- Course ECEG-5162 (Database Systems), credit 3.0
- Subject ECEg-5162, prerequisite ECEg-3101 (Data Structures)
- CourseSection ECEg-5162, Semester I, faculty assigned, capacity 40-50, enrolled_count 0-5
- Enrollment: student + section, status "Enrolled"
- Exam, SubjectComponent, SectionAssessment with max_score and weight_pct
- StudentMarks and/or SemesterResult records for GPA calculation

---
*Document generated from comprehensive repository inspection. Test priorities and scenarios based on actual implementation evidence.*