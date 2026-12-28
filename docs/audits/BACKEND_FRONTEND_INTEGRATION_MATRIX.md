# SIS Backend-Frontend Integration Matrix

## Integration Status by Module

| Backend Module | Backend Operations | Existing Frontend Page | Missing Frontend Work | Status |
|----------------|-------------------|----------------------|----------------------|--------|
| Colleges | GET, POST, PUT, PATCH status, DELETE | ManageCollegesAdmin.jsx | Edit UI, deactivate toggle | ⚠️ Partial |
| Departments | GET, POST, PUT, PATCH status, DELETE | ManageDepartmentsAdmin.jsx | Edit UI, deactivate toggle | ⚠️ Partial |
| Registrars | GET, POST, PATCH, PATCH status | **None (new page created)** | None — ManageRegistrarsAdmin.jsx created | ✅ Complete |
| Semesters | GET, POST, PUT, PATCH activate/close | ManageSemestersAdmin.jsx | Edit UI, close button | ⚠️ Partial |
| Students | GET (all, me), POST, PUT, PATCH status, DELETE | ManageStudentAdmin.jsx | Edit UI linked | ⚠️ Partial |
| Faculties | GET, POST, PUT, DELETE, PATCH status | ManageFacultyAdmin.jsx | Edit UI linked | ⚠️ Partial |
| Subjects | GET, POST, PUT, DELETE, prerequisites | ManageSubjectsAdmin.jsx | Edit/delete UI | ⚠️ Partial |
| Sections | GET, POST, PUT, DELETE, roster | ManageSectionsAdmin.jsx | Edit/cancel UI | ⚠️ Partial |
| Enrollments | GET my, POST, DELETE | CourseRegistrationStudent.jsx | None | ✅ Complete |

## Frontend Pages Inventory

### Admin Pages (20)
| Page | File | Backend API | Status |
|------|------|-------------|--------|
| Admin Panel Dashboard | AdminPanelDashboard.jsx | /api/dashboard | ✅ |
| Manage Colleges | ManageCollegesAdmin.jsx | /api/colleges | ⚠️ Missing edit/deactivate |
| Manage Departments | ManageDepartmentsAdmin.jsx | /api/departments | ⚠️ Missing edit/deactivate |
| Manage Registrars | ManageRegistrarsAdmin.jsx | /api/registrars | ✅ Complete (new) |
| Manage Users | ManageUsersAdmin.jsx | /api/admin/users | ✅ |
| Manage Students | ManageStudentAdmin.jsx | /api/students, /api/registrars/students | ⚠️ API shape fixed |
| Manage Faculties | ManageFacultyAdmin.jsx | /api/faculties | ⚠️ API shape fixed |
| Manage Semesters | ManageSemestersAdmin.jsx | /api/semesters | ⚠️ Missing edit/close |
| Manage Subjects | ManageSubjectsAdmin.jsx | /api/subjects | ⚠️ Missing edit/delete |
| Manage Sections | ManageSectionsAdmin.jsx | /api/sections | ⚠️ Missing edit/cancel |
| Audit Logs | AuditLogsAdmin.jsx | /api/admin/audit-logs | ✅ |


## API Response Shape Issues Fixed

| File | Issue | Fix |
|------|-------|-----|
| ManageStudentAdmin.jsx | `res.data` (expects array) but backend returns `{success, data: [...]}` | Changed to `res.data?.data \|\| res.data \|\| []` |
| ManageFacultyAdmin.jsx | `res.data` (expects array) but backend returns `{success, data: [...]}` | Changed to `res.data?.data \|\| res.data \|\| []` |

## API Endpoint Mismatches Fixed

| File | Old Endpoint | New Endpoint | Reason |
|------|-------------|--------------|--------|
| ManageStudentAdmin.jsx | `DELETE /api/students/:id` | `PATCH /api/registrars/students/:id/account-status` | Backend uses soft-deactivate via registrar endpoint |
| ManageStudentAdmin.jsx | `PUT /api/students/active-inactive/:user_id` | `PATCH /api/registrars/students/:id/account-status` | Consistent with registrar-scoped student management |
| ManageStudentAdmin.jsx | Button calls `deleteStudent` (deactivate only) | `toggleStudentStatus` (toggle both ways) | ActivateDeactivateButton should toggle, not just deactivate |

## College Scope Enforcement in Frontend

- College Registrar sidebar shows "College Registrar" group with scoped operations
- `requireCollegeScope` middleware enforces DB-level filtering on all GET list endpoints
- Frontend does not submit college_id for authorization; resolved from JWT on backend

| Dashboard | GET role-based | Admin/Faculty/Student/Registrar dashboards | None | ✅ Complete |
