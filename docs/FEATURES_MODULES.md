# Features & Modules Reference — Haramaya University SIS

## 1. Role vs. Feature Matrix

| # | Module | Admin | Faculty | Student |
|---|--------|:-----:|:-------:|:-------:|
| 1 | **Authentication & Password Reset** | ✅ Full | ✅ Full | ✅ Full |
| 2 | **Student Management** | ✅ CRUD | — | — |
| 3 | **Faculty Management** | ✅ CRUD | — | — |
| 4 | **Class & Course Management** | ✅ CRUD | — | — |
| 5 | **Subject & Component Setup** | ✅ CRUD | — | — |
| 6 | **Timetable (Manual + Auto-Generate)** | ✅ Manage | 👁️ View | 👁️ View |
| 7 | **Attendance (Mark / Update / Reports)** | 📊 Reports | ✅ Mark / Update | 👁️ Own |
| 8 | **Session Planning** | — | ✅ CRUD | 👁️ View |
| 9 | **Exam & Exam Timetable** | ✅ Manage | — | 👁️ View |
| 10 | **Marks Entry & Result Generation** | ✅ Generate | ✅ Enter Marks | 👁️ View |
| 11 | **Rankings & Backlogs** | ✅ View | — | 👁️ Own |
| 12 | **Hall Ticket (Client PDF)** | — | — | ✅ Download |
| 13 | **Fee Structure & Collection** | ✅ Manage | — | — |
| 14 | **Fee Receipt (Server PDF)** | ✅ Print | — | ✅ Download |
| 15 | **Notifications** | ✅ Send / Manage | 👁️ View | 👁️ View |
| 16 | **Events** | ✅ Manage | 👁️ View | 👁️ View |
| 17 | **Faculty Feedback** | 📊 Evaluate | 👁️ View Own | ✅ Submit |
| 18 | **Learning Materials** | — | ✅ Upload | 👁️ Download |
| 19 | **Reports & Analytics** | ✅ All Reports | 📊 Class Reports | — |
| 20 | **Feature Flags & Settings** | ✅ Toggle | — | — |

---

## 2. Backend API Modules (`backend/src/routes/`)

All routes are mounted in [`backend/app.js`](../backend/app.js) under `/api`:

| Module | Route Prefix | Route File | Primary Controller |
|--------|-------------|------------|-------------------|
| Authentication | `/api/auth` | `authRoutes.js` | `authControllers.js` |
| Password Reset | `/api/reset-password`, `/reset-password` | `passwordResetRoutes.js` | `passwordResetController.js` |
| Dashboard | `/api/dashboard` | `dashboardRoutes.js` | `dashboardController.js` |
| Students | `/api/students` | `studentRoutes.js` | `studentController.js` |
| Faculty | `/api/faculties` | `facultyRoutes.js` | `facultyController.js` |
| Classes | `/api/classes` | `classRoutes.js` | `classController.js` |
| Subjects | `/api/subjects` | `subjectRoutes.js` | `subjectControllers.js` |
| Subject Components | `/api/components` | `subjectComponentRoutes.js` | `subjectComponentController.js` |
| Timetables | `/api/timetables` | `timetableRoutes.js` | `timetableController.js` |
| Attendance | `/api/attendance` | `attendanceRoutes.js` | `attendanceController.js` |
| Session Planning | `/api/session` | `sessionPlanningRoutes.js` | `sessionPlanningController.js` |
| Exams | `/api/exams` | `examRoutes.js` | `examController.js` |
| Exam Timetable | `/api/exam-timetable` | `examTimetableRoutes.js` | `examTimetableController.js` |
| Marks | `/api/marks` | `marksRoutes.js` | `marksController.js` |
| Results | `/api/results` | `resultRoutes.js` | `resultController.js` |
| Student Results | `/api/student-results` | `studentResultRoutes.js` | `studentResultController.js` |
| Backlogs | `/api/backlogs` | `backlogRoutes.js` | `backlogController.js` |
| Rankings | `/api/rankings` | `rankingRoutes.js` | `rankingController.js` |
| Hall Tickets | `/api/hall-tickets` | `hallticketRoutes.js` | `hallticketController.js` |
| Fees & Payments | `/api/fee` | `feeStatusRoutes.js` | `feeStatusController.js` |
| Fee Receipts (PDF) | `/api/fee-receipts` | `printFeeRoutes.js` | `printFeeController.js` |
| Reports | `/api/reports` | `studentReportRoutes.js` | `studentReportController.js` |
| Notifications | `/api/notifications` | `notificationRoutes.js` | `notificationController.js` |
| Events | `/api/event` | `eventsRouts.js` | `eventControllers.js` |
| Feedback | `/api/feedback` | `feedbackRoutes.js` | `feedbackController.js` |
| Learning Materials | `/api/learning-materials` | `learningMaterialRoutes.js` | `learningMaterialController.js` |
| Profile Pictures | `/api/profile` | `profilePictureRoutes.js` | `profilePictureController.js` |
| Feature Flags | `/api/feature` | `featureFlagRoutes.js` | `featureFlagController.js` |

---

## 3. Frontend Panel Modules (`frontend/src/Pages/`)

### 3.1 Public & Shared Pages
- `HomePage.jsx`, `KnowMore.jsx`, `AboutUs.jsx`, `LoginPage.jsx`, `RegisterPage.jsx`, `ForgotPassword.jsx`, `Unauthorized.jsx`, `PageNotFound.jsx`, `NotAvailablePage.jsx`
- Shared Dashboard Views: `Dashboard.jsx`, `Classroom.jsx`, `Events.jsx`, `NotificationPage.jsx`, `ViewTimeTable.jsx`

### 3.2 Admin Panel (`frontend/src/Pages/Admin/`)
- **People**: `ManageFacultyAdmin`, `AddFacultyAdmin`, `EditFacultyAdmin`, `ManageStudentAdmin`, `AddStudentAdmin`, `EditStudentAdmin`
- **Academics**: `AddCourseAdmin`, `AddClassAdmin`, `EditClassroomAdmin`, `ManageSubjectsAdmin`, `AddSubjectAdmin`, `EditSubjectAdmin`, `CreateSubjectComponentAdmin`, `AddTimeTableAdmin`, `EditTimeTableAdmin`
- **Examinations**: `CreateExamAdmin`, `AddExamTimeTableAdmin`, `GenerateExamResultAdmin`
- **Finance**: `ViewFeeStructureAdmin`, `CreateFeeStructureAdmin`, `CheckFeeStatusAdmin`, `PayFeeAdmin`
- **Reports**: `StudentReportAdmin`, `DatewiseReportAdmin`, `ClasswiseReportAdmin`, `OverallClassReportAdmin`
- **Communication & System**: `SendNotificationAdmin`, `ManageNotificationsAdmin`, `EditNotificationAdmin`, `CreateEventAdmin`, `EditEventAdmin`, `FeedbackEvaluationAdmin`, `ManageProfileAdmin`, `ManageSettingsAdmin`

### 3.3 Faculty Panel (`frontend/src/Pages/Faculty/`)
- `FacultyPanelDashboard`
- `TakeAttendanceFaculty`, `UpdateAttendanceFaculty`
- `SessionPlanningFaculty`, `UpdateSessionPlanningFaculty`, `ViewSessionPlanFaculty`
- `EnterExamMarksFaculty`
- `UploadLearningMaterialFaculty`
- `ViewFeedbackFaculty`
- `ChangeCredentials`

### 3.4 Student Panel (`frontend/src/Pages/Student/`)
- `StudentPanelDashboard`
- `ViewTimeTableStudent`
- `ViewAttendanceReportStudent`
- `ViewExamResultStudent`
- `GenerateHallTicketStudent` (client-side PDF)
- `PrintFeeReceiptStudent` (PDF receipt)
- `LearningMaterialStudent`
- `FacultyFeedbackStudent`
- `ManageProfileStudent`
