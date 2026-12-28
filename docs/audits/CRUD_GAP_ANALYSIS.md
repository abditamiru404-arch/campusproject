# SIS CRUD Gap Analysis

## Summary
This document identifies all missing CRUD operations across the SIS backend and frontend, with prioritized remediation plan.

## Backend CRUD Gap Summary

| Entity | Create | Read | Update | Delete/Deactivate | Scope Enforcement | Status |
|--------|--------|------|--------|-------------------|-------------------|--------|
| Colleges | ✅ | ✅ | ✅ | ✅ (soft) | ✅ Admin/Central/College | Complete |
| Departments | ✅ | ✅ | ✅ | ✅ (soft) | ✅ Admin/Central/College | Complete |
| Semesters | ✅ | ✅ | ✅ | ✅ (close) | ✅ Admin/Central/College | Complete |
| Subjects | ✅ | ✅ | ✅ | ✅ (with dep checks) | ✅ Admin | Complete |
| Sections | ✅ | ✅ | ✅ | ✅ (cancel) | ✅ Admin/Faculty | Complete |
| Students | ✅ | ✅ | ✅ | ✅ (account status) | ✅ Admin/Registrar | Complete |
| Faculties | ✅ | ✅ | ✅ | ✅ (soft-deactivate) | ✅ Admin | Complete |
| Registrars | ✅ | ✅ | ✅ | ✅ (account status) | ✅ Admin | Complete |
| Admin Users | ✅ | ✅ | ✅ | ✅ (status toggle) | ✅ Admin | Complete |

## Frontend CRUD Gap Summary

| Page | Create | Read | Update | Delete/Deactivate | Search | Filter | Pagination | Status |
|------|--------|------|--------|-------------------|--------|--------|------------|--------|
| ManageCollegesAdmin | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | Missing edit/delete UI |
| ManageDepartmentsAdmin | ✅ | ✅ | ❌ | ❌ | ✅ | ✅ (college) | ❌ | Missing edit/delete UI |
| ManageRegistrarsAdmin | ✅ | ✅ | ✅ | ✅ (status) | ❌ | ❌ | ❌ | **New page created** |
| ManageSemestersAdmin | ✅ | ✅ | ❌ | ✅ (close missing) | ❌ | ❌ | ❌ | Missing edit UI |
| ManageStudentAdmin | ✅ | ✅ | ⚠️ (navigate) | ✅ | ✅ | ❌ | ❌ | API shape fixed |
| ManageFacultyAdmin | ✅ | ✅ | ⚠️ (navigate) | ✅ | ✅ | ❌ | ❌ | API shape fixed |
| ManageSubjectsAdmin | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | Missing edit/delete UI |
| ManageSectionsAdmin | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | Missing edit/cancel UI |

## Key Gaps Fixed

### Backend (completed)
1. ✅ `DELETE /api/colleges/:id` — with dependent department check
2. ✅ `PATCH /api/colleges/:id/status` — activate/deactivate college
3. ✅ `DELETE /api/departments/:id` — with dependent faculty/student/course check
4. ✅ `PATCH /api/departments/:id/status` — activate/deactivate department
5. ✅ `PUT /api/semesters/:id` — edit semester details
6. ✅ `PATCH /api/semesters/:id/close` — close semester
7. ✅ `PUT /api/sections/:id` — edit section (capacity validation)
8. ✅ `DELETE /api/sections/:id` — cancel section (enrollment check)
9. ✅ `DELETE /api/subjects/:id` — with dependent section/enrollment check
10. ✅ `PATCH /api/registrars/:id` — update registrar
11. ✅ `PATCH /api/registrars/:id/status` — activate/deactivate registrar
12. ✅ `PATCH /api/students/:id/account-status` — activate/deactivate student
13. ✅ `PATCH /api/admin/users/:id` — update user profile and role
14. ✅ Faculty soft-deactivate (preserve teaching history)
15. ✅ Circular prerequisite detection
16. ✅ Audit logging on all sensitive CRUD operations
17. ✅ College scope filtering on GET endpoints
18. ✅ Central Registrar + College Registrar semester activation

### Frontend (completed)
1. ✅ Created `ManageRegistrarsAdmin.jsx` — full registrar CRUD UI
2. ✅ Registered `ManageRegistrarsAdmin` route in App.jsx
3. ✅ Added Registrar to Admin sidebar navigation
4. ✅ Fixed `ManageStudentAdmin.jsx` — API response shape (`res.data?.data`)
5. ✅ Fixed `ManageFacultyAdmin.jsx` — API response shape (`res.data?.data`)
6. ✅ Fixed `ManageStudentAdmin.jsx` — student ID field references (`student.student_id`)
7. ✅ Fixed `ManageFacultyAdmin.jsx` — faculty ID field references (`faculty.faculty_id`)
8. ✅ Fixed `ManageStudentAdmin.jsx` — ActivateDeactivateButton calls toggleStudentStatus
9. ✅ Changed student delete to account deactivation (soft delete)

## Remaining Gaps (Future Work)

### Backend
- ⬜ Pagination on subject routes
- ⬜ Search/filter on most list endpoints
- ⬜ `enrollmentService.js` model imports fix (P0 — pre-existing runtime crash)

### Frontend
- ⬜ Edit UI for colleges (`EditCollegeAdmin.jsx`)
- ⬜ Edit UI for departments (`EditDepartmentAdmin.jsx`)
- ⬜ Edit UI for subjects (`EditSubjectAdmin.jsx` — exists but not linked)
- ⬜ Edit UI for sections (`EditSectionAdmin.jsx`)
- ⬜ Close semester button in `ManageSemestersAdmin.jsx`
- ⬜ Edit/cancel UI in `ManageSectionsAdmin.jsx`
- ⬜ Search and pagination on admin management pages
