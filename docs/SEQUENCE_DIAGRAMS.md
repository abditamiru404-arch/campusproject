# Actor Sequence Diagrams

> Developed as an academic project at Haramaya University by Mammazeyin Tadesse (0696/15), Abdi Tamiru (0012/15), Abel Asfawu (0060/15) and Leta Shambe (0667/15).

This document shows the end-to-end request/response sequence for each system actor across the React SPA, Express REST API, middleware guards, and relational database.

---

## 1. Shared Authentication Sequence (All Actors)

Every actor signs in through the same cookie-based JWT flow before entering their role-specific panel.

```mermaid
sequenceDiagram
    actor User as Any Actor
    participant SPA as React SPA (/LoginPage)
    participant API as Express API (/api/auth)
    participant DB as Relational DB (users, roles)

    User->>SPA: Submit username + password
    SPA->>API: POST /api/auth/login (withCredentials: true)
    API->>DB: Query User + Role by username
    DB-->>API: User record + bcrypt hash
    API->>API: Verify password & sign JWT
    API-->>SPA: 200 OK + Set-Cookie: token (HttpOnly) + redirectTo
    SPA->>API: GET /api/auth/me (ProtectedRoute check)
    API-->>SPA: 200 OK + canonical role & scope metadata
    SPA-->>User: Redirect to actor dashboard
```

---

## 2. Administrator (`Admin`)

Manages university-wide governance: colleges, departments, registrars, semesters, courses/subjects, sections, users, exams, results, and system feature flags.

```mermaid
sequenceDiagram
    actor Admin
    participant SPA as Admin Panel (/admin/Dashboard)
    participant Auth as authMiddleware + adminMiddleware
    participant Ctrl as Governance / Academic Controllers
    participant DB as DB (colleges, departments, semesters, users, featureflags)

    Admin->>SPA: Open governance or academic management page
    SPA->>Auth: Request with HttpOnly token cookie
    Auth->>Auth: Verify JWT & role == Admin
    Auth->>Ctrl: Forward authorized request
    Ctrl->>DB: Create/Update college, department, semester, or user (transaction)
    DB-->>Ctrl: Persisted record
    Ctrl-->>SPA: 200/201 JSON response
    SPA-->>Admin: Show updated table / toast confirmation
```

---

## 3. Central Registrar (`central_registrar`)

Exercises university-wide academic oversight across all colleges without single-college restrictions.

```mermaid
sequenceDiagram
    actor CentralReg as Central Registrar
    participant SPA as Central Registrar Panel (/registrar/dashboard/central)
    participant Guard as authMiddleware + scopeMiddleware
    participant Ctrl as registrarController / enrollmentController / costSharingController
    participant DB as DB (colleges, students, enrollments, term_academic_summaries)

    CentralReg->>SPA: Request cross-college academic or enrollment records
    SPA->>Guard: GET/POST /api/registrar/... or /api/enrollments/...
    Guard->>Guard: Verify role == central_registrar (scope_type = central)
    Guard->>Ctrl: Allow university-wide scope
    Ctrl->>DB: Query or update records across all colleges
    DB-->>Ctrl: Scoped dataset
    Ctrl-->>SPA: 200 OK JSON
    SPA-->>CentralReg: Render university-wide academic records
```

---

## 4. College Registrar (`college_registrar` / `Registrar`)

Restricted by `resolveCollegeScope` / `requireCollegeScope` to records belonging to their assigned college (`college_id`).

```mermaid
sequenceDiagram
    actor CollegeReg as College Registrar
    participant SPA as College Registrar Panel (/registrar/dashboard/college)
    participant Scope as authMiddleware + requireCollegeScope
    participant Ctrl as registrarController / enrollmentController / costSharingController
    participant DB as DB (students, course_sections, enrollments, cost_sharing_agreements)

    CollegeReg->>SPA: Enroll student or review college academic/cost-sharing records
    SPA->>Scope: Request with HttpOnly token cookie
    Scope->>Scope: Resolve assigned college_id from registrar profile
    alt Target record belongs to another college
        Scope-->>SPA: 403 Forbidden (cross-college access denied)
    else Target record belongs to assigned college
        Scope->>Ctrl: Forward with resolvedCollegeId
        Ctrl->>DB: Execute college-scoped query/transaction
        DB-->>Ctrl: Result rows
        Ctrl-->>SPA: 200/201 JSON
        SPA-->>CollegeReg: Display updated college records
    end
```

---

## 5. Department Head (`DepartmentHead`)

Restricted by `resolveDepartmentScope` / `requireDepartmentHeadScope` to courses, sections, and student progress within their assigned department (`department_id`).

```mermaid
sequenceDiagram
    actor DeptHead as Department Head
    participant SPA as Department Head Panel (/department-head/dashboard)
    participant Scope as authMiddleware + requireDepartmentHeadScope
    participant Ctrl as departmentHeadController
    participant DB as DB (departments, courses, course_sections, enrollments)

    DeptHead->>SPA: Review department courses, sections, or student standing
    SPA->>Scope: GET /api/department-head/...
    Scope->>Scope: Verify is_department_head & head_department_id
    Scope->>Ctrl: Forward with resolvedDepartmentId
    Ctrl->>DB: Query courses, sections, and enrollments for department_id
    DB-->>Ctrl: Department-scoped records
    Ctrl-->>SPA: 200 OK JSON
    SPA-->>DeptHead: Render department dashboard & reports
```

---

## 6. Faculty / Instructor (`Faculty`)

Manages assigned sections: rosters, attendance, session planning, assessments/marks, and learning materials. Enforces instructor assignment (`assertSectionInstructor`) and active-term write locks (`assertActiveTermForWrite`).

```mermaid
sequenceDiagram
    actor Faculty
    participant SPA as Faculty Panel (/faculty/dashboard)
    participant Guards as authMiddleware + assertSectionInstructor + termLockMiddleware
    participant Svc as teachingService / learningMaterialController
    participant DB as DB (course_sections, attendances, section_assessments, section_assessment_marks, learningmaterials)

    Faculty->>SPA: Record attendance, enter marks, or upload material
    SPA->>Guards: POST/PATCH /api/teacher-workspace/... or /api/learning-materials/...
    Guards->>Guards: Verify instructor owns section & semester is open
    alt Term is closed for writes
        Guards-->>SPA: 403 TERM_READ_ONLY
    else Authorized on open term
        Guards->>Svc: Validate weights (<= 100%) & score bounds
        Svc->>DB: Upsert attendance / marks / material metadata
        DB-->>Svc: Saved record
        Svc-->>SPA: 200/201 JSON
        SPA-->>Faculty: Confirm saved attendance/marks/upload
    end
```

---

## 7. Student (`Student`)

Self-service actor restricted to their own records: course registration/drop, timetable, attendance, exam results, transcripts, hall tickets, fee receipts, and signing cost-sharing agreements.

```mermaid
sequenceDiagram
    actor Student
    participant SPA as Student Panel (/student/dashboard)
    participant Guard as authMiddleware + Student Self Scope
    participant Svc as enrollmentService / resultController / costSharingController
    participant DB as DB (enrollments, course_sections, subject_prerequisites, semesterresults, cost_sharing_agreements)

    Student->>SPA: Register for a section, view results, or sign cost-sharing
    SPA->>Guard: Request with HttpOnly token cookie
    Guard->>Guard: Resolve student_id from authenticated session
    Guard->>Svc: Forward self-scoped request
    Svc->>DB: Check active term, prerequisites, capacity, or ownership
    alt Rule violated (prerequisite missing, section full, or foreign record)
        Svc-->>SPA: 400/403/409 Safe domain error
    else Valid request
        Svc->>DB: Commit transaction (enrollment / signed agreement / read)
        DB-->>Svc: Updated record
        Svc-->>SPA: 200/201 JSON
        SPA-->>Student: Update schedule, results, or agreement status
    end
```

---

## 8. Finance Officer (`FinanceOfficer`)

Manages institutional cost-sharing agreements, financial clearance evaluation, and cumulative student obligation summaries.

```mermaid
sequenceDiagram
    actor Finance as Finance Officer
    participant SPA as Finance Panel (/finance/dashboard)
    participant Guard as authMiddleware + FinanceOfficer / CostSharing Scope
    participant Svc as costSharingService / costSharingController
    participant DB as DB (cost_sharing_agreements, students, colleges)

    Finance->>SPA: Create agreement, verify signing, or update clearance status
    SPA->>Guard: GET/POST/PATCH /api/cost-sharing/...
    Guard->>Guard: Verify FinanceOfficer role
    Guard->>Svc: Validate money in integer cents & state transition
    Svc->>DB: Persist agreement or clearance status (HOLD / PENDING / APPROVED)
    DB-->>Svc: Saved agreement / clearance record
    Svc-->>SPA: 200/201 JSON
    SPA-->>Finance: Update agreement & clearance dashboard
```
