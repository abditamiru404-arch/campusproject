# Business Logic and Workflows

## Identity and access

Users authenticate with a username and bcrypt-hashed password. Successful login creates a short-lived JWT in an HttpOnly `token` cookie. Inactive accounts are rejected.

Roles include Admin, Central Registrar, College Registrar, Department Head, Faculty, Student, and Finance Officer. Backend middleware canonicalizes common role aliases and applies record-level scope in addition to role checks.

Public self-registration is limited to Student and Faculty. Privileged accounts are provisioned through administrative workflows.

## Academic setup

- Colleges contain departments; departments belong to colleges.
- Courses and subjects belong to the academic catalog.
- Sections connect a subject, semester, instructor, schedule, and capacity.
- Prerequisite records prevent enrollment when required prior subjects are incomplete.
- Semester activation and closure control whether academic writes are allowed.

## Enrollment

Enrollment workflows verify:

1. The student and section are in an allowed scope.
2. The semester is active and the add/drop deadline has not passed.
3. The student is eligible and not already enrolled in the section.
4. Prerequisite and credit-load rules are satisfied.
5. Capacity is available.

Capacity changes and enrollment writes are transactional. Dropping or completing an enrollment updates its status and section counts according to the controller workflow.

## Teaching and attendance

Faculty can access only assigned sections unless an authorized governance role explicitly provides oversight access. Attendance entries are checked against the section roster and duplicate session rules. Assessments have bounded scores and weights; marks must remain within the assessment maximum.

Session plans connect faculty, subjects, classes, lecture numbers, dates, topics, and statuses.

## Results and backlogs

Subject components provide internal, external, assignment, attendance, quiz, and backlog-related assessment data. Result generation calculates subject outcomes and semester/cumulative GPA values.

A failed subject can create or update a backlog and its attempts. A later passing attempt can clear the backlog. CGPA calculations use the latest graded attempt per subject, and failed attempts contribute attempted credits but zero quality points.

## Finance and cost sharing

Fee structures, student fee assignments, payments, balances, and PDF receipts are separate from cost-sharing agreements.

Cost-sharing agreements track beneficiary status, signing status, and clearance status. Signing must precede clearance approval. Managers and students are subject to role and college scope checks; students cannot access another student's agreements.

## Communication and content

Administrators and faculty can send notifications to individual or grouped recipients in their course; every authenticated user can read only notifications addressed to them. Events belong to a course. Feedback connects students and faculty. Learning materials are uploaded by authorized faculty and downloaded through an authorized API route.

The notification-send feature flag can disable sending without a frontend redeployment. Existing inboxes remain readable, and role/course authorization checks still apply. A flag-store outage fails closed with a safe unavailable response; only Admins can inspect or toggle flags.
