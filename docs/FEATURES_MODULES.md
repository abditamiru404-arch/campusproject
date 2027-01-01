# Features and Modules

## Backend route groups

All API mounts are registered in `backend/app.js`.

| Module | Prefix | Route module |
| --- | --- | --- |
| Authentication | `/api/auth` | `authRoutes.js` |
| Password reset | `/reset-password` | `passwordResetRoutes.js` |
| Dashboard | `/api/dashboard` | `dashboardRoutes.js` |
| Students and self-service | `/api/students` | `studentRoutes.js` |
| Faculty | `/api/faculties` | `facultyRoutes.js` |
| Classes | `/api/classes` | `classRoutes.js` |
| Subjects and prerequisites | `/api/subjects` | `subjectRoutes.js` |
| Subject components | `/api/components` | `subjectComponentRoutes.js` |
| Timetables | `/api/timetables` | `timetableRoutes.js` |
| Attendance | `/api/attendance` | `attendanceRoutes.js` |
| Session planning | `/api/session` | `sessionPlanningRoutes.js` |
| Exams | `/api/exams` | `examRoutes.js` |
| Exam timetable | `/api/exam-timetable` | `examTimetableRoutes.js` |
| Marks | `/api/marks` | `marksRoutes.js` |
| Results | `/api/results` | `resultRoutes.js` |
| Student results | `/api/student-results` | `studentResultRoutes.js` |
| Backlogs | `/api/backlogs` | `backlogRoutes.js` |
| Rankings | `/api/rankings` | `rankingRoutes.js` |
| Hall tickets | `/api/hall-tickets` | `hallticketRoutes.js` |
| Fees and payments | `/api/fee` | `feeStatusRoutes.js` |
| Fee receipts | `/api/fee-receipts` | `printFeeRoutes.js` |
| Reports | `/api/reports` | `studentReportRoutes.js` |
| Notifications | `/api/notifications` | `notificationRoutes.js` |
| Events | `/api/event` | `eventsRoutes.js` |
| Feedback | `/api/feedback` | `feedbackRoutes.js` |
| Learning materials | `/api/learning-materials` | `learningMaterialRoutes.js` |
| Profiles | `/api/profile` | `profilePictureRoutes.js` |
| Feature flags | `/api/feature` | `featureFlagRoutes.js` |
| Semesters | `/api/semesters` | `semesterRoutes.js` |
| Sections | `/api/sections` | `sectionRoutes.js` |
| Enrollment | `/api/enrollments` | `enrollmentRoutes.js` |
| Departments | `/api/departments` | `departmentRoutes.js` |
| Colleges | `/api/colleges` | `collegeRoutes.js` |
| Registrar workflows | `/api/registrar`, `/api/registrars` | `registrarRoutes.js` |
| Admin governance | `/api/admin` | `adminGovernanceRoutes.js` |
| Department-head workflows | `/api/department-head` | `departmentHeadRoutes.js` |
| Teacher workspace | `/api/teacher` | `teacherWorkspaceRoutes.js` |
| Cost sharing | `/api/cost-sharing` | `costSharingRoutes.js` |

## Frontend areas

- **Public/shared:** home, about, login, registration, password reset, dashboard shell, notifications, events, timetable, unauthorized, and not-found pages.
- **Admin:** people, academic catalog, sections, semesters, exams, results, fees, reports, users, registrars, settings, and governance.
- **Registrar:** central and college-scoped student standing, enrollment, rosters, academic summaries, and cost-sharing management.
- **Department head:** department overview, courses, sections, directory, and academic progress.
- **Faculty:** section workspace, roster, attendance, assessments, marks, session plans, learning materials, feedback, and credentials.
- **Student:** self-service overview, course registration/audit, schedule, attendance, results, transcript, hall ticket, learning materials, feedback, profile, and cost-sharing summary.
- **Finance Officer:** cost-sharing dashboard, agreements, forms, details, signing, and clearance.

The complete route and page wiring is checked by `frontend/scripts/audit-routes.mjs` and the actor tests.
