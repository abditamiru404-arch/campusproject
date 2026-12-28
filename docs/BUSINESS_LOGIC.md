# Business Logic & Workflows — Haramaya University SIS

## 1. Identity, Authentication & RBAC

- **Three System Roles**: `Admin`, `Faculty`, and `Student` (stored in `Role` and linked to `User`).
- **Authentication Flow**:
  - Users log in with `username` and `password` (`POST /api/auth/login`).
  - Passwords are verified against `bcrypt` hashes (`authControllers.js`).
  - Inactive accounts (`user.status === "inactive"`) are blocked with `403 Access Denied`.
  - On success, a **2-hour JWT** containing `{ uid, role, course_id, name }` is signed and stored in an **HTTP-only cookie** (`token`), and the user is routed to their role-specific dashboard (`/admin/Dashboard`, `/faculty/dashboard`, `/student/dashboard`).
- **Course-Scoped Administration**: Admins are scoped to a `course_id`, ensuring they manage students, classes, subjects, and exams within their assigned program.
- **Password Reset**: Handled via OTP/token email delivery (`nodemailer` via `sendEmail.js` and `passwordResetController.js`).

---

## 2. Automated Onboarding & Academic Setup

### 2.1 Student & Faculty Provisioning
- **Transactional Creation**: Creating a student (`studentController.js`) or faculty member (`facultyController.js`) runs inside a **Sequelize transaction** so `User` and `Student`/`Faculty` records are created atomically.
- **Auto-Generated IDs**:
  - `generateEnrollmentId(course_id)`: Generates unique student enrollment IDs (used as both `student_id` and login `username`).
  - `generateFacultyId(course_id)`: Generates unique faculty identifiers.
- **Class / Batch Generation**: `generateClasses.js` automates class/batch creation per course and academic year (`academicYear.js`).

---

## 3. Timetable Generation Business Rules

The automated timetable engine ([`generateTimeTable.js`](../backend/src/services/generateTimeTable.js)) schedules classes for a `course_id` and `semester` (`Odd` → semesters 1, 3, 5; `Even` → semesters 2, 4, 6) under the following constraints:

1. **Weekly Grid**: **6 days/week** (`monday`–`saturday`) × **5 lecture slots/day** (30 total slots per class).
2. **Faculty Conflict Prevention**: Tracks `facultyBusy[faculty_id][day][slot]` globally across all classes so no faculty member is double-booked in the same slot.
3. **Daily Subject Cap**: A subject can be scheduled at most **2 times per day** in the same class (`taughtToday < 2`).
4. **Weekly Lecture Quota**: Decrements `remainingLectures` from `subject.lecture_per_week` until all required weekly lectures are placed.
5. **Randomization**: Shuffles candidate subjects on each pick to avoid repetitive daily patterns.

---

## 4. Attendance & Session Planning

- **Faculty-Only Marking**: Only `Faculty` users can mark or update attendance (`attendanceController.js`).
- **Bulk Marking**: Attendance for an entire class is submitted as an array and inserted atomically via `Attendance.bulkCreate(..., { transaction, validate: true })`.
- **Duplicate Prevention**: Database unique constraints catch duplicate attendance submissions for the same `(student_id, subject_id, lecture_no, date)` and return `409 Conflict`.
- **Session Planning**: Faculty create topic-wise lesson/session plans per `subject_id` and `class_pk`; students can view the planned curriculum.
- **Reporting**: Supports date-wise, class-wise, overall class, and individual student attendance analytics.

---

## 5. Examination, Marks, Results & Backlogs

```mermaid
flowchart LR
    Exam["1. Create Exam\n(Admin)"] --> ET["2. Exam Timetable\n(Admin)"]
    ET --> Comp["3. Subject Components\n(Internal / External / Practical)"]
    Comp --> Marks["4. Enter Marks\n(Faculty)"]
    Marks --> Res["5. Generate Results\n(Admin)"]
    Res --> Pass{"Passed all\ncomponents?"}
    Pass -- "Yes" --> SemRes["SemesterResult +\nRankings"]
    Pass -- "No" --> BL["Create Backlog +\nTrack BacklogAttempts"]
```

1. **Component-Based Grading**: Subjects are divided into `SubjectComponent` records (e.g., Internal, External, Practical), allowing granular marks entry in `StudentMarks`.
2. **Result Computation**: `resultController.js` aggregates component marks into `SubjectResult` and `SemesterResult` records and computes class/course rankings (`rankingController.js`).
3. **Backlog Lifecycle**:
   - Failed subjects automatically generate a `Backlog` record linked to `first_failed_exam_id`.
   - Subsequent re-examinations are recorded in `BacklogAttempt`.
   - Clearing the subject updates the backlog with `cleared_exam_id`.
4. **Hall Tickets**: Students generate downloadable A4 PDF hall tickets on the client side using `html2canvas` + `jsPDF` (`pdfGenerator.js`).

---

## 6. Finance & Fee Management

1. **Fee Structure**: Admin defines `FeeStructure` per course/semester/academic year.
2. **Fee Assignment**: `assignStudentFeesService.js` assigns applicable `StudentFee` records to students.
3. **Payment Processing**: Admin records payments in `FeePayment`, updating the student's paid/pending balance.
4. **Server-Side PDF Receipts**: `printFeeController.js` uses **PDFKit** to stream official fee payment receipts directly from the backend.

---

## 7. Runtime Governance (Feature Flags)

- The `FeatureFlag` table stores boolean `is_active` flags for system modules.
- Admin can toggle features on or off in **Manage Settings** (`ManageSettingsAdmin.jsx`) without redeploying the server.
- Backend routes protected by `featureGuard(featureKey)` immediately return `403 Feature is currently disabled` when a flag is turned off.
