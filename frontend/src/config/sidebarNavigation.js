import {
  LayoutDashboard,
  Users,
  GraduationCap,
  BookOpen,
  Calendar,
  FileText,
  FileCheck,
  Award,
  BarChart2,
  Bell,
  CalendarDays,
  BookMarked,
  KeyRound,
  Building2,
  Landmark,
  ShieldCheck,
  ClipboardList,
  FilePlus2,
  Upload,
  MessageSquare,
  Settings,
  Megaphone,
  CalendarClock,
  ListChecks,
  FolderOpen,
  Ticket,
  ScrollText,
  Presentation,
  HandCoins,
  FileSignature,
} from "lucide-react";
import { getUser } from "../utils/auth";
import { normalizeRole, ROLES, isRegistrarRole } from "../utils/roles";

/**
 * Sidebar navigation — the ONE source of truth for panel navigation.
 *
 * Audited problem: the previous configuration exposed only 8 of the ~45 admin
 * pages and omitted Student Hall Ticket / Learning Materials / Feedback and the
 * whole Faculty teaching set, so most of the application was unreachable from
 * the UI. Groups below mirror the module structure in the page inventory.
 *
 * Financial (private-campus) modules are intentionally absent: no fee structure,
 * fee status, payment or receipt routes are surfaced anywhere in this navigation.
 */

const item = (label, path, icon) => ({ label, to: path, icon });

/** Admin — university governance and academic administration. */
const buildAdminNavigation = (dashboardPath) => [
  {
    group: "Overview",
    items: [item("Dashboard", dashboardPath, LayoutDashboard)],
  },
  {
    group: "People",
    items: [
      item("Students", `${dashboardPath}/ManageStudentAdmin`, GraduationCap),
      item("Add Student", `${dashboardPath}/AddStudentAdmin`, FilePlus2),
      item("Faculty", `${dashboardPath}/ManageFacultyAdmin`, Users),
      item("Add Faculty", `${dashboardPath}/AddFacultyAdmin`, FilePlus2),
      item("Users & Roles", `${dashboardPath}/ManageUsersAdmin`, ShieldCheck),
      item("Registrars", `${dashboardPath}/ManageRegistrarsAdmin`, ClipboardList),
    ],
  },
  {
    group: "Academic Structure",
    items: [
      item("Colleges", `${dashboardPath}/ManageCollegesAdmin`, Landmark),
      item("Departments", `${dashboardPath}/ManageDepartmentsAdmin`, Building2),
      item("Academic Terms", `${dashboardPath}/ManageSemestersAdmin`, CalendarDays),
      item("Subjects", `${dashboardPath}/ManageSubjectsAdmin`, BookOpen),
      item("Add Subject", `${dashboardPath}/AddSubjectAdmin`, FilePlus2),
      item("Subject Components", `${dashboardPath}/CreateSubjectComponentAdmin`, ListChecks),
      item("Courses", `${dashboardPath}/AddCourseAdmin`, FilePlus2),
      item("Classes", `${dashboardPath}/AddClassAdmin`, Presentation),
      item("Sections", `${dashboardPath}/ManageSectionsAdmin`, BookMarked),
    ],
  },
  {
    group: "Timetable",
    items: [
      item("Build Timetable", `${dashboardPath}/AddTimeTableAdmin`, Calendar),
      item("View Timetable", `${dashboardPath}/ViewTimetable`, CalendarClock),
    ],
  },
  {
    group: "Examinations & Results",
    items: [
      item("Exams", `${dashboardPath}/CreateExamAdmin`, FileText),
      item("Exam Timetable", `${dashboardPath}/AddExamTimeTableAdmin`, CalendarClock),
      item("Marks Entry", `${dashboardPath}/EnterExamMarksFaculty`, FileCheck),
      item("Generate Results", `${dashboardPath}/GenerateExamResultAdmin`, Award),
      item("Feedback Evaluation", `${dashboardPath}/FeedbackEvaluationAdmin`, MessageSquare),
    ],
  },
  {
    group: "Cost Sharing",
    items: [
      item("Cost-Sharing Overview", `${dashboardPath}/CostSharingDashboard`, HandCoins),
      item("Agreements", `${dashboardPath}/CostSharingAgreements`, FileSignature),
      item("Clearance", `${dashboardPath}/CostSharingClearance`, FileCheck),
    ],
  },
  {
    group: "Reports",
    items: [
      item("Student Report", `${dashboardPath}/StudentReportAdmin`, BarChart2),
      item("Date-wise Report", `${dashboardPath}/DatewiseReportAdmin`, CalendarDays),
      item("Class-wise Report", `${dashboardPath}/ClasswiseReportAdmin`, BarChart2),
      item("Overall Class Report", `${dashboardPath}/OverallClassReportAdmin`, ScrollText),
    ],
  },
  {
    group: "Communication",
    items: [
      item("Send Notification", `${dashboardPath}/SendNotificationAdmin`, Megaphone),
      item("Manage Notifications", `${dashboardPath}/ManageNotificationsAdmin`, Bell),
      item("Events", `${dashboardPath}/Events`, CalendarDays),
      item("Inbox", `${dashboardPath}/notifications`, Bell),
    ],
  },
  {
    group: "System",
    items: [
      item("Audit Logs", `${dashboardPath}/AuditLogsAdmin`, FileText),
      item("Settings", `${dashboardPath}/ManageSettingsAdmin`, Settings),
      item("My Profile", `${dashboardPath}/ManageProfileAdmin`, KeyRound),
    ],
  },
];

/** Faculty — teaching, attendance, assessment and learning materials. */
const buildFacultyNavigation = (dashboardPath, user) => {
  const teaching = [
    item("My Dashboard", dashboardPath, LayoutDashboard),
    item("Section Roster", `${dashboardPath}/SectionRosterFaculty`, Users),
    item("Take Attendance", `${dashboardPath}/TakeAttendanceFaculty`, FileCheck),
    item("Update Attendance", `${dashboardPath}/UpdateAttendanceFaculty`, ListChecks),
    item("Session Planning", `${dashboardPath}/SessionPlanningFaculty`, BookMarked),
    item("Update Session Plan", `${dashboardPath}/UpdateSessionPlanningFaculty`, BookMarked),
    item("View Session Plans", `${dashboardPath}/ViewSessionPlanFaculty`, FolderOpen),
    item("Enter Exam Marks", `${dashboardPath}/EnterExamMarksFaculty`, Award),
    item("Learning Materials", `${dashboardPath}/UploadLearningMaterialFaculty`, Upload),
    item("Student Feedback", `${dashboardPath}/ViewFeedbackFaculty`, MessageSquare),
    item("My Timetable", `${dashboardPath}/ViewTimetable`, Calendar),
  ];

  if (user?.is_department_head) {
    teaching.push(item("Department Head", "/department-head/dashboard", Building2));
  }

  return [
    { group: "Teaching", items: teaching },
    {
      group: "Reports",
      items: [
        item("Date-wise Attendance", `${dashboardPath}/DatewiseReportAdmin`, CalendarDays),
        item("Class-wise Attendance", `${dashboardPath}/ClasswiseReportAdmin`, BarChart2),
        item("Overall Class Report", `${dashboardPath}/OverallClassReportAdmin`, ScrollText),
      ],
    },
    {
      group: "Account",
      items: [
        item("Inbox", `${dashboardPath}/notifications`, Bell),
        item("Change Password", `${dashboardPath}/ChangeCredentials`, KeyRound),
      ],
    },
  ];
};

/** Student — academic self-service. */
const buildStudentNavigation = (dashboardPath) => [
  {
    group: "My Academics",
    items: [
      item("Dashboard", dashboardPath, LayoutDashboard),
      item("Course Registration", `${dashboardPath}/CourseRegistrationStudent`, BookOpen),
      item("Course Audit", `${dashboardPath}/CourseAuditStudent`, ListChecks),
      item("My Timetable", `${dashboardPath}/MyScheduleStudent`, Calendar),
      item("Session Plans", `${dashboardPath}/ViewSessionPlanFaculty`, FolderOpen),
      item("Attendance", `${dashboardPath}/ViewAttendanceReportStudent`, BarChart2),
      item("Exam Results", `${dashboardPath}/ViewExamResultStudent`, FileText),
      item("Grades & Transcript", `${dashboardPath}/AcademicTranscriptStudent`, Award),
    ],
  },
  {
    group: "Services",
    items: [
      item("Hall Ticket", `${dashboardPath}/GenerateHallTicketStudent`, Ticket),
      item("Learning Materials", `${dashboardPath}/LearningMaterialStudent`, FolderOpen),
      item("Faculty Feedback", `${dashboardPath}/FacultyFeedbackStudent`, MessageSquare),
      item("Cost Sharing", `${dashboardPath}/CostSharingStudentSummary`, HandCoins),
    ],
  },
  {
    group: "Account",
    items: [
      item("My Profile", `${dashboardPath}/ManageProfileStudent`, Users),
      item("Inbox", `${dashboardPath}/notifications`, Bell),
      item("Change Password", `${dashboardPath}/ChangeCredentials`, KeyRound),
    ],
  },
];

/** Registrar — scoped operations (tab-based dashboard + admin sub-modules). */
const buildRegistrarNavigation = (dashboardPath) => {
  const user = getUser();
  const isCentral =
    normalizeRole(user?.role) === ROLES.CENTRAL_REGISTRAR || user?.scope_type === "CENTRAL";

  return [
    {
      group: isCentral ? "Central Registrar" : "College Registrar",
      items: [
        item("Overview", dashboardPath, LayoutDashboard),
        item(isCentral ? "Students & Status" : "College Students", `${dashboardPath}?tab=students`, GraduationCap),
        item("Registrations & Rosters", `${dashboardPath}?tab=registrations`, BookMarked),
        item(isCentral ? "Grades & GPA Records" : "Attendance & Grades", `${dashboardPath}?tab=records`, Award),
        item(isCentral ? "Colleges & Terms" : "Departments & Terms", `${dashboardPath}?tab=colleges`, Landmark),
        item("Departments", `${dashboardPath}/ManageDepartmentsAdmin`, Building2),
        item("Academic Terms", `${dashboardPath}/ManageSemestersAdmin`, CalendarDays),
        item("Sections", `${dashboardPath}/ManageSectionsAdmin`, BookMarked),
      ],
    },
    {
      group: "Cost Sharing",
      items: [
        item("Cost-Sharing Overview", `${dashboardPath}/CostSharingDashboard`, HandCoins),
        item("Agreements", `${dashboardPath}/CostSharingAgreements`, FileSignature),
        item("Clearance", `${dashboardPath}/CostSharingClearance`, FileCheck),
      ],
    },
    {
      group: "Account",
      items: [
        item("Inbox", `${dashboardPath}/notifications`, Bell),
        item("Change Password", `${dashboardPath}/ChangeCredentials`, KeyRound),
      ],
    },
  ];
};

/** Department Head — department curriculum, sections, directory, progress. */
const buildDepartmentHeadNavigation = (dashboardPath) => [
  {
    group: "Department Head",
    items: [
      item("Overview", dashboardPath, LayoutDashboard),
      item("Department Courses", `${dashboardPath}?tab=courses`, BookOpen),
      item("Sections & Scheduling", `${dashboardPath}?tab=sections`, CalendarDays),
      item("Faculty & Students", `${dashboardPath}?tab=directory`, Users),
      item("Academic Progress", `${dashboardPath}?tab=progress`, BarChart2),
      item("My Teaching", "/faculty/dashboard", GraduationCap),
    ],
  },
  {
    group: "Account",
    items: [
      item("Inbox", `${dashboardPath}/notifications`, Bell),
      item("Change Password", `${dashboardPath}/ChangeCredentials`, KeyRound),
    ],
  },
];

/** Finance Officer — the cost-sharing module only. */
const buildFinanceNavigation = (dashboardPath) => [
  {
    group: "Cost Sharing",
    items: [
      // The finance panel's index route *is* the cost-sharing overview; the
      // previous `${dashboardPath}/CostSharingDashboard` has no matching route
      // in the finance branch of the router and landed on "Page not found".
      item("Overview", dashboardPath, HandCoins),
      item("Agreements", `${dashboardPath}/CostSharingAgreements`, FileSignature),
      item("Clearance", `${dashboardPath}/CostSharingClearance`, FileCheck),
    ],
  },
  {
    group: "Account",
    items: [
      item("Inbox", `${dashboardPath}/notifications`, Bell),
      item("Change Password", `${dashboardPath}/ChangeCredentials`, KeyRound),
    ],
  },
];

export const getSidebarNavigation = (role, dashboardPath) => {
  const canonical = normalizeRole(role);
  const user = getUser();

  if (canonical === ROLES.ADMIN) return buildAdminNavigation(dashboardPath);

  if (isRegistrarRole(canonical)) return buildRegistrarNavigation(dashboardPath);

  if (canonical === ROLES.DEPARTMENT_HEAD || dashboardPath === "/department-head/dashboard") {
    return buildDepartmentHeadNavigation(dashboardPath);
  }

  if (canonical === ROLES.FACULTY) return buildFacultyNavigation(dashboardPath, user);

  if (canonical === ROLES.STUDENT) return buildStudentNavigation(dashboardPath);

  if (canonical === ROLES.FINANCE_OFFICER) return buildFinanceNavigation(dashboardPath);

  return [];
};

export default getSidebarNavigation;
