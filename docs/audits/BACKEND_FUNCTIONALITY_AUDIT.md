# SIS Backend Functionality Audit

## Overview
Complete audit of the Haramaya University Student Information System backend implementation.

## Database Models & Relationships

| Model | File | Key Fields | Relationships |
|-------|------|------------|---------------|
| Role | Role.js | role_id, role_name | hasMany User |
| User | User.js | user_id, username, password, role_id, status | belongsTo Role, hasOne Faculty/Student/Registrar/Admin |
| College | College.js | college_id, college_code, college_name, is_active | hasMany Department, Registrar; belongsTo Faculty (Dean) |
| Department | Department.js | department_id, department_code, department_name, college_id, is_active | belongsTo College; hasMany Course, Faculty, Student |
| Faculty | Faculty.js | faculty_id, user_id, course_id, is_active | belongsTo User; hasMany CourseSection |
| Student | Student.js | student_id, user_id, course_id, department_id | belongsTo User, Course, Department; hasMany Enrollment |
| CourseSection | CourseSection.js | section_id, subject_id, semester_id, faculty_id, capacity, enrolled_count, is_active | belongsTo Subject, Semester, Faculty; hasMany Enrollment |
| Semester | Semester.js | semester_id, academic_year, term, is_active, add_drop_deadline | hasMany CourseSection |
| Subject | Subject.js | subject_id, course_id, subject_name, credit | belongsTo Course; hasMany SubjectPrerequisite |
| SubjectPrerequisite | SubjectPrerequisite.js | subject_id, prerequisite_subject_id | belongsTo Subject (self-referencing M:N) |
| Enrollment | Enrollment.js | enrollment_id, student_id, section_id, status | belongsTo Student, CourseSection |
| Registrar | Registrar.js | registrar_id, user_id, scope_type, college_id | belongsTo User, College |
| AuditLog | AuditLog.js | log_id, actor_user_id, actor_role, action, target_entity, target_id, details | — |

## API Endpoints Inventory

### Authentication (`/api/auth`)
| Method | Endpoint | Controller | Auth | Description |
|--------|----------|------------|------|-------------|
| POST | /login | login | Public | User login with JWT |
| POST | /register | register | Public | User registration |
| POST | /logout | logout | authMiddleware | Clear session cookie |
| GET | /me | getMe | authMiddleware | Get current user profile |
| GET | /verify | inline | authMiddleware | Verify token |

### Colleges (`/api/colleges`)
| Method | Endpoint | Controller | Auth | Scope |
|--------|----------|------------|------|-------|
| GET | / | getColleges | authMiddleware + requireCollegeScope | Admin: all, Central: all, College: own |
| POST | / | createCollege | authMiddleware + requireRoles("Admin") | Admin only |
| PUT | /:id | updateCollege | authMiddleware + requireRoles("Admin") | Admin only |
| PATCH | /:id/status | toggleCollegeStatus | authMiddleware + requireRoles("Admin") | Admin only |
| DELETE | /:id | deleteCollege | authMiddleware + requireRoles("Admin") | Admin only |

### Departments (`/api/departments`)
| Method | Endpoint | Controller | Auth | Scope |
|--------|----------|------------|------|-------|
| GET | / | getDepartments | authMiddleware + requireCollegeScope | Admin: all, Central: all, College: own |
| POST | / | createDepartment | authMiddleware + adminMiddleware | Admin only |
| PUT | /:id | updateDepartment | authMiddleware + adminMiddleware | Admin only |
| PATCH | /:id/status | toggleDepartmentStatus | authMiddleware + adminMiddleware | Admin only |
| DELETE | /:id | deleteDepartment | authMiddleware + adminMiddleware | Admin only |

### Semesters (`/api/semesters`)
| Method | Endpoint | Controller | Auth |
|--------|----------|------------|------|
| GET | / | getSemesters | authMiddleware |
| POST | / | createSemester | authMiddleware + adminMiddleware |
| PUT | /:id | updateSemester | authMiddleware + adminMiddleware |
| PATCH | /:id/activate | activateSemester | authMiddleware (Admin/Central/College Registrar) |
| PATCH | /:id/close | closeSemester | authMiddleware (Admin/Central/College Registrar) |

### Subjects (`/api/subjects`)
| Method | Endpoint | Controller | Auth |
|--------|----------|------------|------|
| GET | / | getAllSubjects | authMiddleware + adminMiddleware |
| POST | / | createSubject | authMiddleware + adminMiddleware |
| GET | /:subject_id | getSubjectById | authMiddleware + adminMiddleware |
| PUT | /:subject_id | updateSubjectById | authMiddleware + adminMiddleware |
| DELETE | /:subject_id | deleteSubjectById | authMiddleware + adminMiddleware |
| GET | /:subject_id/prerequisites | getSubjectPrerequisites | authMiddleware |
| POST | /:subject_id/prerequisites | addSubjectPrerequisite | authMiddleware + adminMiddleware |
| DELETE | /:subject_id/prerequisites/:prereq_id | removeSubjectPrerequisite | authMiddleware + adminMiddleware |

### Sections (`/api/sections`)
| Method | Endpoint | Controller | Auth |
|--------|----------|------------|------|
| GET | / | getSections | authMiddleware (faculty-scoped) |
| POST | / | createSection | authMiddleware + adminMiddleware |
| PUT | /:id | updateSection | authMiddleware + adminMiddleware |
| DELETE | /:id | cancelSection | authMiddleware + adminMiddleware |
| GET | /:id/roster | getSectionRoster | authMiddleware + adminOrFacultyMiddleware |


### Students (`/api/students`)
| Method | Endpoint | Controller | Auth |
|--------|----------|------------|------|
| GET | /me/overview | getMyStudentOverview | authMiddleware + requireStudentSelf |
| GET | /me/course-audit | getMyCourseAudit | authMiddleware + requireStudentSelf |
| PATCH | /me/profile | updateMyStudentProfile | authMiddleware + requireStudentSelf |
| POST | / | createStudent | authMiddleware + adminMiddleware |
| GET | / | getAllStudents | authMiddleware + adminMiddleware |
| GET | /:id | getStudentById | authMiddleware + adminMiddleware |
| PUT | /:id | updateStudentById | authMiddleware + adminMiddleware |
| DELETE | /:id | deleteStudentById | authMiddleware + adminMiddleware |
| PUT | /active-inactive/:user_id | activeInactiveFaculty | authMiddleware + adminMiddleware |
