/**
 * Development database bootstrap for SQLite (no MySQL server required).
 *
 *   npm run db:sqlite            # create missing tables, keep existing data
 *   npm run db:sqlite -- --force # drop and recreate everything, then reseed
 *
 * Why a dedicated script instead of `sequelize.sync()` inside `app.js`:
 *   • SQLite has no equivalent of `database/College_ERP_System.sql`, so the
 *     schema has to be generated from the Sequelize models. Both model trees
 *     must be registered — the routes use `src/model`, while a few services and
 *     `seedPhase1.js` use `src/models` — and their table names do not collide.
 *   • syncing on every boot would silently rewrite a developer's data.
 *
 * Seeded accounts all use the password from `DEV_SEED_PASSWORD`
 * (`Password@123` by default) and cover every actor the frontend has a panel
 * for, so each role can be exercised without hand-creating users:
 *
 *   admin             → Admin              (ROLE001)
 *   registrar         → Registrar          (ROLE004, college scope)
 *   centralregistrar  → central_registrar   (ROLE005, university scope)
 *   collegeregistrar  → college_registrar   (ROLE006, single college)
 *   departmenthead    → DepartmentHead      (ROLE007, head of DEP001)
 *   faculty           → Faculty             (ROLE002)
 *   student           → Student             (ROLE003)
 *   finance           → FinanceOfficer      (ROLE008, cost-sharing module)
 *
 * The account/password/landing-page table is documented in
 * `docs/testing/TEST_ACCOUNTS.md`. Re-running this script is safe: every row is
 * created only when it is missing (`findOrCreate`), so an existing dev database
 * gains the new actors without losing data.
 */
import bcrypt from "bcrypt";
import { sequelize, dbInfo } from "../config/db.js";
import { seedPhase1 } from "./seedPhase1.js";
import {
  Role,
  User,
  Admin,
  Faculty,
  Student,
  Registrar,
  College,
  Department,
  Course,
  Semester,
} from "../model/index.js";

// Register the second (newer) model tree as well. It shares the same Sequelize
// instance and uses different table names, so a single sync covers both.
import "../models/index.js";

const force = process.argv.includes("--force");
const skipPhase1 = process.argv.includes("--skip-phase1");

const DEMO_PASSWORD = process.env.DEV_SEED_PASSWORD || "Password@123";
const DEMO_ROLE_IDS = {
  Admin: "ROLE001",
  Faculty: "ROLE002",
  Student: "ROLE003",
  Registrar: "ROLE004",
  // Registrar scopes are separate role names because `scopeMiddleware` and
  // `roleRedirectMap` key off them (`central_registrar` / `college_registrar`).
  central_registrar: "ROLE005",
  college_registrar: "ROLE006",
  // Name kept as `DepartmentHead`: `requireRoles("Admin","DepartmentHead")` and
  // `DEPARTMENT_HEAD_ALIASES` are case/format specific.
  DepartmentHead: "ROLE007",
  // Name kept as `FinanceOfficer`: `MANAGER_ROLES` in costSharingController.
  FinanceOfficer: "ROLE008",
};

const seed = async () => {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  const college = await College.findOrCreate({
    where: { college_id: "COL001" },
    defaults: {
      college_id: "COL001",
      college_code: "CICT",
      college_name: "College of Computing and Informatics",
    },
  }).then(([row]) => row);

  const department = await Department.findOrCreate({
    where: { department_id: "DEP001" },
    defaults: {
      department_id: "DEP001",
      department_code: "CS",
      college_id: college.college_id,
      department_name: "Department of Computer Science",
    },
  }).then(([row]) => row);

  // Admin/Faculty/Student.course_id is a foreign key to `courses.course_id`
  // (not to `departments`), so a course row has to exist before any profile.
  const course = await Course.findOrCreate({
    where: { course_id: "CRS001" },
    defaults: {
      course_id: "CRS001",
      department_id: department.department_id,
      course_name: "BSc in Computer Science",
      duration: "4",
    },
  }).then(([row]) => row);

  const roles = {};
  for (const [roleName, roleId] of Object.entries(DEMO_ROLE_IDS)) {
    const [role] = await Role.findOrCreate({
      where: { role_id: roleId },
      defaults: { role_id: roleId, role_name: roleName },
    });
    roles[roleName] = role;
  }

  const upsertUser = async (username, roleName) => {
    const [user] = await User.findOrCreate({
      where: { username },
      defaults: {
        username,
        password: passwordHash,
        role_id: roles[roleName].role_id,
        status: "active",
      },
    });
    return user;
  };

  const adminUser = await upsertUser("admin", "Admin");
  const registrarUser = await upsertUser("registrar", "Registrar");
  const facultyUser = await upsertUser("faculty", "Faculty");
  const studentUser = await upsertUser("student", "Student");
  const centralRegistrarUser = await upsertUser("centralregistrar", "central_registrar");
  const collegeRegistrarUser = await upsertUser("collegeregistrar", "college_registrar");
  const departmentHeadUser = await upsertUser("departmenthead", "DepartmentHead");
  const financeUser = await upsertUser("finance", "FinanceOfficer");

  await Admin.findOrCreate({
    where: { user_id: adminUser.user_id },
    defaults: {
      admin_id: "ADM001",
      user_id: adminUser.user_id,
      course_id: course.course_id,
      name: "System Administrator",
      email: "admin@haramaya.edu.et",
      contact_number: "+251911000001",
    },
  });

  await Registrar.findOrCreate({
    where: { user_id: registrarUser.user_id },
    defaults: {
      registrar_id: "REG001",
      user_id: registrarUser.user_id,
      scope_type: "COLLEGE",
      college_id: college.college_id,
      full_name: "College Registrar",
      email: "registrar@haramaya.edu.et",
      phone: "+251911000004",
    },
  });

  // Central and college registrar profiles, so the scope-aware pages have data.
  await Registrar.findOrCreate({
    where: { user_id: centralRegistrarUser.user_id },
    defaults: {
      registrar_id: "REG002",
      user_id: centralRegistrarUser.user_id,
      scope_type: "CENTRAL",
      // The model rejects a university-wide registrar bound to one college.
      college_id: null,
      full_name: "Central Registrar",
      email: "central.registrar@haramaya.edu.et",
      phone: "+251911000005",
    },
  });

  await Registrar.findOrCreate({
    where: { user_id: collegeRegistrarUser.user_id },
    defaults: {
      registrar_id: "REG003",
      user_id: collegeRegistrarUser.user_id,
      scope_type: "COLLEGE",
      college_id: college.college_id,
      full_name: "College Registrar (test)",
      email: "college.registrar@haramaya.edu.et",
      phone: "+251911000006",
    },
  });

  const faculty = await Faculty.findOrCreate({
    where: { user_id: facultyUser.user_id },
    defaults: {
      faculty_id: "FAC001",
      user_id: facultyUser.user_id,
      course_id: course.course_id,
      name: "Dr. Faculty Member",
      email: "faculty@haramaya.edu.et",
      phone: "+251911000002",
    },
  }).then(([row]) => row);

  // Department Head profile: the login branch resolves `head_department_id`
  // through `Department.head_faculty_id`, so the department must point at this
  // faculty row for the scope middleware to accept the session.
  const departmentHeadFaculty = await Faculty.findOrCreate({
    where: { user_id: departmentHeadUser.user_id },
    defaults: {
      faculty_id: "FAC002",
      user_id: departmentHeadUser.user_id,
      course_id: course.course_id,
      name: "Dr. Department Head",
      email: "department.head@haramaya.edu.et",
      phone: "+251911000007",
    },
  }).then(([row]) => row);

  await Department.update(
    { head_faculty_id: departmentHeadFaculty.faculty_id },
    { where: { department_id: department.department_id } },
  );

  await Student.findOrCreate({
    where: { user_id: studentUser.user_id },
    defaults: {
      student_id: "STU001",
      user_id: studentUser.user_id,
      department_id: department.department_id,
      course_id: course.course_id,
      name: "Sample Student",
      dob: "2004-01-15",
      gender: "Male",
      email: "student@haramaya.edu.et",
      admission_year: 2022,
      year_of_study: "FY",
      academic_status: "Active",
    },
  });

  // One active term, so term-gated screens have something to read.
  await Semester.findOrCreate({
    where: { academic_year: "2026-2027", term: "Fall" },
    defaults: {
      academic_year: "2026-2027",
      term: "Fall",
      start_date: "2026-09-14",
      end_date: "2027-01-22",
      add_drop_deadline: "2026-09-28",
      is_active: true,
    },
  });

  console.log("\nTest accounts — one per actor (password: %s)", DEMO_PASSWORD);
  console.table([
    { username: "admin", role: "Admin", profile: "ADM001", landsOn: "/admin/Dashboard" },
    { username: "registrar", role: "Registrar (college)", profile: "REG001", landsOn: "/registrar/dashboard" },
    { username: "centralregistrar", role: "central_registrar", profile: "REG002", landsOn: "/registrar/dashboard/central" },
    { username: "collegeregistrar", role: "college_registrar", profile: "REG003", landsOn: "/registrar/dashboard/college" },
    { username: "departmenthead", role: "DepartmentHead", profile: departmentHeadFaculty.faculty_id, landsOn: "/department-head/dashboard" },
    { username: "faculty", role: "Faculty", profile: faculty.faculty_id, landsOn: "/faculty/dashboard" },
    { username: "student", role: "Student", profile: "STU001", landsOn: "/student/dashboard" },
    { username: "finance", role: "FinanceOfficer", profile: "(none — cost-sharing only)", landsOn: "/finance/dashboard" },
  ]);
  console.log("See docs/testing/TEST_ACCOUNTS.md for what each actor can reach.");
};

const run = async () => {
  if (!dbInfo.isSqlite && !process.argv.includes("--allow-non-sqlite")) {
    console.error(
      "Refusing to run: DB_DIALECT is %s. This script recreates the schema and is meant for\n" +
        "SQLite development databases. Set DB_DIALECT=sqlite (see backend/.env.example), or pass\n" +
        "--allow-non-sqlite if you really mean it.",
      dbInfo.dialect
    );
    process.exit(1);
  }

  try {
    await sequelize.authenticate();
    const models = Object.keys(sequelize.models).length;
    console.log(`Syncing ${models} models${force ? " (force: tables recreated)" : ""}…`);
    await sequelize.sync(force ? { force: true } : {});
    console.log("Schema ready.");
    await seed();

    // The 3NF model tree (`src/models`) has its own richer demo dataset, used by
    // the phase-1..3 service tests and by the newer dashboards.
    if (!skipPhase1) {
      console.log("\nSeeding the 3NF demo dataset (seedPhase1)…");
      await seedPhase1();
    }
    console.log(`\nSQLite database ready at ${dbInfo.storage}`);
  } catch (error) {
    console.error("\nDatabase initialisation failed:", error.message);
    if (/FOREIGN KEY/i.test(error.message)) {
      console.error(
        "This is usually a circular foreign-key between legacy models. Re-run with\n" +
          "`--force` after removing dev.sqlite, or set DB_SQLITE_FORCE_FK=0 to skip constraints."
      );
    }
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
};

run();
