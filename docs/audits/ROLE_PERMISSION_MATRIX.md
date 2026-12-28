# SIS Role Permission Matrix

## University Hierarchy
```
Haramaya University
  ├── Administrator → System configuration and governance
  ├── Central Registrar → University-wide academic oversight
  └── Colleges
      ├── College Registrar → Access exclusively to assigned college
      └── Departments
          ├── Faculty / Instructors
          └── Students
```

## Permission Matrix by Entity

| Entity | Admin | Central Registrar | College Registrar | Faculty | Student |
|--------|-------|-------------------|-------------------|---------|---------|
| Colleges | Full CRUD | Read | Own college read | None | None |
| Departments | Full CRUD | Read | Own college read | Assigned dept read | Own dept read |
| User accounts | Full management | Read | Scoped read | Assigned roster read | Own profile |
| Registrar accounts | Full management | Read | None | None | None |
| Faculty | Full CRUD | Read | Scoped read | Own profile | Assigned instructor read |
| Students | Full CRUD | Scoped read/update standing | Scoped read/update standing | Assigned roster read | Own profile |
| Semesters | Full management | Read/oversight + activate/close | Read + activate/close | Read | Read |
| Subjects | Full CRUD | Read | Scoped read | Assigned course read | Available course read |
| Prerequisites | Full CRUD | Read | Read | Read | Read |
| Course sections | Full CRUD | Read/monitor | Scoped read/monitor | Assigned sections | Available sections |
| Registration | Administrative oversight | University oversight | College oversight | Assigned roster read | Own add/drop |
| Attendance | Oversight | Read | Read within college | Assigned section management | Own report read |
| Assessment marks | Oversight | Read | Read within college | Assigned section management | Own result read |
| Transcripts | Authorized oversight | Read | Read within college | None by default | Own transcript |

## Role-Based Route Access

### Administrator (`requireRoles("Admin")`)
- `/api/colleges` — POST, PUT, PATCH status, DELETE
- `/api/departments` — POST, PUT, PATCH status, DELETE
- `/api/semesters` — POST, PUT
- `/api/subjects` — POST, PUT, DELETE
- `/api/sections` — POST, PUT, DELETE
- `/api/students` — POST, PUT, DELETE
- `/api/faculties` — POST, PUT, DELETE
- `/api/registrars` — POST
- `/api/registrars/:registrar_id` — PATCH, PATCH status
- `/api/admin/users` — POST, PATCH, PATCH status
- `/api/admin/audit-logs` — GET

### Central Registrar (`scope_type: "CENTRAL"`)
- `/api/colleges` — GET (all colleges)
- `/api/departments` — GET (all departments)
- `/api/semesters` — GET, PATCH activate/close
- `/api/registrars` — GET
- `/api/registrars/students` — GET, PATCH status
- `/api/registrars/enrollments` — GET
- `/api/results/cgpa` — GET

### College Registrar (`scope_type: "COLLEGE"`, `college_id: X`)
- `/api/colleges` — GET (own college only, via requireCollegeScope)
- `/api/departments` — GET (own college departments only)
- `/api/semesters` — GET, PATCH activate/close
- `/api/registrars/students` — GET, PATCH status (own college students only)
- `/api/registrars/enrollments` — GET (own college only)

### Faculty / Instructor
- `/api/sections` — GET (own assigned sections via isFacultyUser)
- `/api/sections/:id/roster` — GET (own sections only)
- `/api/teacher/sections/:sectionId/...` — assessments, marks, attendance (own sections)
- `/api/marks/enter-marks` — POST (own sections)
- `/api/marks/bulk-enter-marks` — POST (own sections)

### Student
- `/api/enrollments/my` — GET, POST, DELETE (own enrollments)
- `/api/enrollments/transcript` — GET (own transcript)
- `/api/students/me/overview` — GET (own profile)
- `/api/students/me/course-audit` — GET (own audit)
- `/api/students/me/profile` — PATCH (own profile)
- `/api/results/cgpa` — GET (own CGPA)

## Authorization Enforcement

### Middleware Used
- `authMiddleware` — JWT verification, attaches `req.user`
- `requireRoles(...)` — Role-based access control with alias support
- `requireCollegeScope` — Resolves college_id from registrar scope, enforces isolation
- `requireDepartmentHeadScope` — Resolves department_id from department head
- `requireStudentSelf` — Ensures students access only their own records
- `verifyTeacherSectionAccess` — Ensures faculty owns the target section
- `adminMiddleware` — Admin-only access
- `adminOrFacultyMiddleware` — Admin or Faculty access

### Scope Resolution Rules
- **Admin**: `resolveCollegeScope` returns `null` (university-wide)
- **Central Registrar**: `resolveCollegeScope` returns `null` (university-wide)
- **College Registrar**: `resolveCollegeScope` returns assigned `college_id`; rejects cross-college requests with 403
- **Others**: Returns `user.college_id || requestedCollegeId || null`
