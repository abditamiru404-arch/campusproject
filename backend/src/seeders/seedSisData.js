import bcrypt from "bcrypt";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import {
  sequelize,
  Role,
  User,
  Department,
  Course,
  Admin,
  Faculty,
  Student,
  Semester,
  Subject,
  SubjectPrerequisite,
  CourseSection,
  College,
  Registrar,
} from "../model/index.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const seedSisData = async () => {
  await sequelize.authenticate();
  const passwordHash = await bcrypt.hash("Password@123", 10);

  // 1. Roles (lookup existing roles by role_name, ensure Registrar exists)
  const adminRole = await Role.findOne({ where: { role_name: "Admin" } });
  const facultyRole = await Role.findOne({ where: { role_name: "Faculty" } });
  const studentRole = await Role.findOne({ where: { role_name: "Student" } });
  if (!adminRole || !facultyRole || !studentRole) {
    throw new Error("Required roles (Admin, Faculty, Student) not found in roles table");
  }
  let registrarRole = await Role.findOne({ where: { role_name: "Registrar" } });
  if (!registrarRole) {
    await sequelize.query(
      "INSERT INTO roles (role_id, role_name, createdAt, updatedAt) VALUES ('ROLE_REG', 'Registrar', NOW(), NOW())"
    ).catch(async () => {
      // Fallback if id column has no default
      const [maxId] = await sequelize.query("SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM roles");
      await sequelize.query(
        "INSERT INTO roles (id, role_id, role_name, createdAt, updatedAt) VALUES (?, 'ROLE_REG', 'Registrar', NOW(), NOW())",
        { replacements: [maxId[0].nextId] }
      );
    });
    registrarRole = await Role.findOne({ where: { role_name: "Registrar" } });
  }

  // 2. Colleges, Departments & Programs
  await College.findOrCreate({
    where: { college_id: "HIT" },
    defaults: {
      college_id: "HIT",
      college_code: "HIT",
      college_name: "Haramaya Institute of Technology",
    },
  });

  const [cci] = await College.findOrCreate({
    where: { college_id: "CCI" },
    defaults: {
      college_id: "CCI",
      college_code: "CCI",
      college_name: "College of Electrical and Computer Engineering",
    },
  });
  if (cci.college_name !== "College of Electrical and Computer Engineering") {
    await cci.update({ college_name: "College of Electrical and Computer Engineering" });
  }

  const [eceDept] = await Department.findOrCreate({
    where: { department_id: "ECE" },
    defaults: {
      department_id: "ECE",
      department_code: "ECEg",
      department_name: "Electrical and Computer Engineering",
      college_id: "HIT",
    },
  });
  if (!eceDept.college_id) {
    await eceDept.update({ college_id: "HIT" });
  }

  await Course.findOrCreate({
    where: { course_id: "ECEG" },
    defaults: {
      course_id: "ECEG",
      department_id: "ECE",
      course_name: "B.Sc. in Electrical and Computer Engineering",
      duration: "5",
    },
  });

  // 3. Users (Admin, Faculty, Student)
  const [adminUser] = await User.findOrCreate({
    where: { username: "ADMIN_HIT_001" },
    defaults: { username: "ADMIN_HIT_001", password: passwordHash, role_id: adminRole.role_id, status: "active" },
  });
  await Admin.findOrCreate({
    where: { user_id: adminUser.user_id },
    defaults: {
      admin_id: "ADMIN_HIT_001",
      user_id: adminUser.user_id,
      course_id: "ECEG",
      name: "HIT Registrar Admin",
      email: "registrar@haramaya.edu.et",
      contact_number: "+251911000001",
    },
  });

  const [facUser] = await User.findOrCreate({
    where: { username: "FAC_HIT_001" },
    defaults: { username: "FAC_HIT_001", password: passwordHash, role_id: facultyRole.role_id, status: "active" },
  });
  await Faculty.findOrCreate({
    where: { faculty_id: "FAC_HIT_001" },
    defaults: {
      faculty_id: "FAC_HIT_001",
      user_id: facUser.user_id,
      course_id: "ECEG",
      name: "Dr. Abebe Kebede",
      phone: "+251911223344",
      email: "abebe.kebede@haramaya.edu.et",
    },
  });

  const [stuUser] = await User.findOrCreate({
    where: { username: "STU_HIT_001" },
    defaults: { username: "STU_HIT_001", password: passwordHash, role_id: studentRole.role_id, status: "active" },
  });
  await Student.findOrCreate({
    where: { student_id: "STU_HIT_001" },
    defaults: {
      student_id: "STU_HIT_001",
      user_id: stuUser.user_id,
      department_id: "ECE",
      course_id: "ECEG",
      name: "Chaltu Tadesse",
      dob: "2004-05-12",
      gender: "Female",
      email: "chaltu.tadesse@haramaya.edu.et",
      admission_year: 2023,
      year_of_study: "LY",
      academic_status: "Active",
    },
  });

  // 4. Semesters
  const [fallSem] = await Semester.findOrCreate({
    where: { academic_year: "2026-2027", term: "Fall" },
    defaults: {
      academic_year: "2026-2027",
      term: "Fall",
      start_date: "2026-09-15",
      end_date: "2027-01-30",
      add_drop_deadline: "2026-12-31",
      is_active: true,
    },
  });

  // 5. Subjects & Prerequisites
  await Subject.findOrCreate({
    where: { subject_id: "ECEg-3101" },
    defaults: {
      subject_id: "ECEg-3101",
      course_id: "ECEG",
      subject_name: "Data Structures & Algorithms",
      description: "Foundational algorithms, trees, graphs, and complexity analysis.",
      credit: 3,
      semester: 5,
      lecture_per_week: 3,
    },
  });

  await Subject.findOrCreate({
    where: { subject_id: "ECEg-5162" },
    defaults: {
      subject_id: "ECEg-5162",
      course_id: "ECEG",
      subject_name: "Database Systems",
      description: "Relational model, SQL, normalization (3NF), transactions, and indexing.",
      credit: 3,
      semester: 7,
      lecture_per_week: 3,
    },
  });

  await SubjectPrerequisite.findOrCreate({
    where: { subject_id: "ECEg-5162", prerequisite_subject_id: "ECEg-3101" },
    defaults: { subject_id: "ECEg-5162", prerequisite_subject_id: "ECEg-3101" },
  });

  // 6. Course Sections
  await CourseSection.findOrCreate({
    where: { subject_id: "ECEg-3101", semester_id: fallSem.semester_id, section_code: "A" },
    defaults: {
      section_code: "A",
      subject_id: "ECEg-3101",
      semester_id: fallSem.semester_id,
      faculty_id: "FAC_HIT_001",
      room: "HIT-B12-101",
      schedule_summary: "Mon / Wed 08:30 - 10:00",
      capacity: 45,
      enrolled_count: 0,
    },
  });

  await CourseSection.findOrCreate({
    where: { subject_id: "ECEg-5162", semester_id: fallSem.semester_id, section_code: "A" },
    defaults: {
      section_code: "A",
      subject_id: "ECEg-5162",
      semester_id: fallSem.semester_id,
      faculty_id: "FAC_HIT_001",
      room: "HIT-B12-204",
      schedule_summary: "Tue / Thu 10:30 - 12:00",
      capacity: 40,
      enrolled_count: 0,
    },
  });

  const [regCentralUser] = await User.findOrCreate({
    where: { username: "REG_CENTRAL_001" },
    defaults: { username: "REG_CENTRAL_001", password: passwordHash, role_id: registrarRole.role_id, status: "active" },
  });
  await Registrar.findOrCreate({
    where: { user_id: regCentralUser.user_id },
    defaults: {
      registrar_id: "REG_CENTRAL_001",
      user_id: regCentralUser.user_id,
      scope_type: "CENTRAL",
      college_id: null,
      full_name: "University Central Registrar",
      email: "central.registrar@haramaya.edu.et",
      phone: "+251911000010",
    },
  });

  const [regHitUser] = await User.findOrCreate({
    where: { username: "REG_HIT_001" },
    defaults: { username: "REG_HIT_001", password: passwordHash, role_id: registrarRole.role_id, status: "active" },
  });
  await Registrar.findOrCreate({
    where: { user_id: regHitUser.user_id },
    defaults: {
      registrar_id: "REG_HIT_001",
      user_id: regHitUser.user_id,
      scope_type: "COLLEGE",
      college_id: "HIT",
      full_name: "HIT College Registrar",
      email: "hit.registrar@haramaya.edu.et",
      phone: "+251911000011",
    },
  });

  console.log("Haramaya SIS sample data seeded successfully.");
  await sequelize.close();
};

seedSisData().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
