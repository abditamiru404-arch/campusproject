/**
 * Development database bootstrap for MySQL.
 *
 *   npm run db:setup              # create missing tables and seed demo actors
 *   npm run db:setup -- --force   # drop and recreate everything, then reseed
 *
 * Why a dedicated script instead of `sequelize.sync()` inside `app.js`:
 *   • The schema is generated from the Sequelize models. Both model trees
 *     must be registered — the routes use `src/model`, while a few services and
 *     `seedPhase1.js` use `src/models` — and their table names do not collide.
 *   • syncing on every boot would silently rewrite a developer's data.
 *
 * Seeded accounts all use the password from `DEV_SEED_PASSWORD`
 * (`Password@123` by default) and cover every actor the frontend has a panel
 * for, so each role can be exercised without hand-creating users:
 *
 *   admin             → Admin              (ROLE001)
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
import { DataTypes, Op, QueryTypes } from "sequelize";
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

  const collegeName = "College of Electrical and Computer Engineering";
  const college =
    (await College.findOne({
      where: {
        [Op.or]: [
          { college_id: "COL001" },
          { college_code: "CICT" },
          { college_name: collegeName },
        ],
      },
    })) ||
    (await College.create({
      college_id: "COL001",
      college_code: "CICT",
      college_name: collegeName,
    }));
  if (college.college_name !== collegeName) {
    await college.update({ college_name: collegeName });
  }

  const departmentName = "Department of Computer Science";
  const department =
    (await Department.findOne({
      where: {
        [Op.or]: [
          { department_id: "DEP001" },
          { college_id: college.college_id, department_name: departmentName },
        ],
      },
    })) ||
    (await Department.create({
      department_id: "DEP001",
      department_code: "CS",
      college_id: college.college_id,
      department_name: departmentName,
    }));

  // Admin/Faculty/Student.course_id is a foreign key to `courses.course_id`
  // (not to `departments`), so a course row has to exist before any profile.
  const courseName = "BSc in Computer Science";
  const course =
    (await Course.findOne({
      where: {
        [Op.or]: [
          { course_id: "CRS001" },
          { department_id: department.department_id, course_name: courseName },
        ],
      },
    })) ||
    (await Course.create({
      course_id: "CRS001",
      department_id: department.department_id,
      course_name: courseName,
      duration: "4",
    }));

  const roles = {};
  const roleColumns = await sequelize.getQueryInterface().describeTable(Role.getTableName());
  for (const [roleName, roleId] of Object.entries(DEMO_ROLE_IDS)) {
    let role = await Role.findOne({
      where: { [Op.or]: [{ role_id: roleId }, { role_name: roleName }] },
    });
    if (!role) {
      if (roleColumns.id) {
        const [{ nextId }] = await sequelize.query(
          "SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM roles",
          { type: QueryTypes.SELECT }
        );
        await sequelize.query(
          "INSERT INTO roles (id, role_id, role_name, createdAt, updatedAt) VALUES (:id, :roleId, :roleName, NOW(), NOW())",
          { replacements: { id: nextId, roleId, roleName } }
        );
        role = await Role.findOne({ where: { role_id: roleId } });
      } else {
        role = await Role.create({ role_id: roleId, role_name: roleName });
      }
    }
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

  // The old generic `registrar` actor duplicated the college-scoped
  // `collegeregistrar` account. Remove only its known seeded profile/account
  // when upgrading an existing development database; leave custom accounts
  // with the same username untouched if they do not match the seeded profile.
  const legacyRegistrar = await User.findOne({ where: { username: "registrar" } });
  if (legacyRegistrar) {
    const legacyRegistrarProfile = await Registrar.findOne({
      where: { registrar_id: "REG001", user_id: legacyRegistrar.user_id },
    });
    if (legacyRegistrarProfile) {
      await legacyRegistrarProfile.destroy();
      await legacyRegistrar.destroy();
      console.log("Removed duplicate seeded college registrar account: registrar (REG001).");
    }
  }

  const adminUser = await upsertUser("admin", "Admin");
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
      email: "central.registrar.dev@local.test",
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
    { username: "centralregistrar", role: "central_registrar", profile: "REG002", landsOn: "/registrar/dashboard/central" },
    { username: "collegeregistrar", role: "college_registrar", profile: "REG003", landsOn: "/registrar/dashboard/college" },
    { username: "departmenthead", role: "DepartmentHead", profile: departmentHeadFaculty.faculty_id, landsOn: "/department-head/dashboard" },
    { username: "faculty", role: "Faculty", profile: faculty.faculty_id, landsOn: "/faculty/dashboard" },
    { username: "student", role: "Student", profile: "STU001", landsOn: "/student/dashboard" },
    { username: "finance", role: "FinanceOfficer", profile: "(none — cost-sharing only)", landsOn: "/finance/dashboard" },
  ]);
  console.log("See docs/testing/TEST_ACCOUNTS.md for what each actor can reach.");
};

const ensureCompatibleColumns = async () => {
  const queryInterface = sequelize.getQueryInterface();
  const additions = [
    ["students", "phone", { type: DataTypes.STRING, allowNull: true }],
    ["students", "address", { type: DataTypes.STRING, allowNull: true }],
    ["students", "current_semester", { type: DataTypes.STRING, allowNull: true }],
    [
      "results",
      "createdAt",
      {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: sequelize.literal("CURRENT_TIMESTAMP"),
      },
    ],
    [
      "results",
      "updatedAt",
      {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: sequelize.literal("CURRENT_TIMESTAMP"),
      },
    ],
  ];

  for (const [table, column, definition] of additions) {
    const columns = await queryInterface.describeTable(table);
    if (!columns[column]) {
      console.log(`Adding missing compatible column ${table}.${column}…`);
      await queryInterface.addColumn(table, column, definition);
    }
  }
};

const run = async () => {
  try {
    await sequelize.authenticate();
    const models = Object.values(sequelize.models);
    if (force) {
      console.log(`Recreating ${models.length} model tables (force)…`);
      await sequelize.sync({ force: true });
    } else {
      const existingTables = new Set(
        (await sequelize.getQueryInterface().showAllTables()).map((table) =>
          String(typeof table === "string" ? table : table.tableName || table.table_name).toLowerCase()
        )
      );
      const missingModels = models.filter((model) => {
        const table = model.getTableName();
        const tableName = String(typeof table === "string" ? table : table.tableName).toLowerCase();
        return !existingTables.has(tableName);
      });

      if (existingTables.size === 0) {
        console.log(`Creating schema for ${models.length} models…`);
        await sequelize.sync();
      } else if (missingModels.length > 0) {
        console.log(`Creating ${missingModels.length} missing model table(s)…`);
        for (const model of missingModels) await model.sync();
      } else {
        console.log("All model tables already exist; leaving existing schema and data unchanged.");
      }
    }
    console.log("Schema ready.");
    await ensureCompatibleColumns();
    await seed();

    // The 3NF model tree (`src/models`) has its own richer demo dataset, used by
    // the phase-1..3 service tests and by the newer dashboards.
    if (!skipPhase1) {
      console.log("\nSeeding the 3NF demo dataset (seedPhase1)…");
      await seedPhase1({ sync: false });
    }
    console.log(`\nMySQL database ready: ${dbInfo.database} at ${dbInfo.host}`);
  } catch (error) {
    console.error("\nDatabase initialisation failed:", error.message);
    console.error(error);
    if (/FOREIGN KEY/i.test(error.message)) {
      console.error(
        "A foreign-key constraint blocked schema creation. Check that the configured MySQL user\n" +
        "can create tables and that the database is empty or compatible with these models."
      );
    }
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
};

run();
