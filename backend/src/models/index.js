import { sequelize } from "../config/db.js";
import { Role } from "./Role.js";
import { College } from "./College.js";
import { Department } from "./Department.js";
import { User } from "./User.js";
import { AcademicYear } from "./AcademicYear.js";
import { AcademicTerm } from "./AcademicTerm.js";
import { Student } from "./Student.js";
import { Teacher } from "./Teacher.js";
import { Course } from "./Course.js";
import { ClassSection } from "./ClassSection.js";
import { Enrollment } from "./Enrollment.js";
import { SectionAssessment } from "./SectionAssessment.js";
import { ExamMark } from "./ExamMark.js";
import { Attendance } from "./Attendance.js";
import { TermAcademicSummary } from "./TermAcademicSummary.js";

/* =====================================================
   1. STRUCTURAL AXIS: University -> College -> Department
   ===================================================== */
College.hasMany(Department, { foreignKey: "college_id", onDelete: "RESTRICT" });
Department.belongsTo(College, { foreignKey: "college_id" });

// Identity & Scope
Role.hasMany(User, { foreignKey: "role_id", onDelete: "RESTRICT" });
User.belongsTo(Role, { foreignKey: "role_id" });

College.hasMany(User, { foreignKey: "college_id", onDelete: "SET NULL" });
User.belongsTo(College, { foreignKey: "college_id" });

Department.hasMany(User, { foreignKey: "department_id", onDelete: "SET NULL" });
User.belongsTo(Department, { foreignKey: "department_id" });

// Students, Teachers & Courses belong to a Department (ancestry to College derived via Department)
User.hasOne(Student, { foreignKey: "user_id", onDelete: "RESTRICT" });
Student.belongsTo(User, { foreignKey: "user_id" });

Department.hasMany(Student, { foreignKey: "department_id", onDelete: "RESTRICT" });
Student.belongsTo(Department, { foreignKey: "department_id" });

User.hasOne(Teacher, { foreignKey: "user_id", onDelete: "RESTRICT" });
Teacher.belongsTo(User, { foreignKey: "user_id" });

Department.hasMany(Teacher, { foreignKey: "department_id", onDelete: "RESTRICT" });
Teacher.belongsTo(Department, { foreignKey: "department_id" });

Department.hasMany(Course, { foreignKey: "department_id", onDelete: "RESTRICT" });
Course.belongsTo(Department, { foreignKey: "department_id" });

// Self-referencing prerequisite
Course.belongsTo(Course, {
  as: "PrerequisiteCourse",
  foreignKey: "prerequisite_course_id",
  onDelete: "SET NULL",
});
Course.hasMany(Course, {
  as: "DependentCourses",
  foreignKey: "prerequisite_course_id",
});

/* =====================================================
   2. TEMPORAL AXIS: AcademicYear -> AcademicTerm -> Sections & History
   ===================================================== */
AcademicYear.hasMany(AcademicTerm, { foreignKey: "academic_year_id", onDelete: "RESTRICT" });
AcademicTerm.belongsTo(AcademicYear, { foreignKey: "academic_year_id" });

AcademicYear.hasMany(Student, { foreignKey: "admission_year_id", onDelete: "RESTRICT" });
Student.belongsTo(AcademicYear, { as: "AdmissionYear", foreignKey: "admission_year_id" });

// ClassSections bind Course + AcademicTerm + Teacher
Course.hasMany(ClassSection, { foreignKey: "course_id", onDelete: "RESTRICT" });
ClassSection.belongsTo(Course, { foreignKey: "course_id" });

AcademicTerm.hasMany(ClassSection, { foreignKey: "term_id", onDelete: "RESTRICT" });
ClassSection.belongsTo(AcademicTerm, { foreignKey: "term_id" });

Teacher.hasMany(ClassSection, { foreignKey: "teacher_id", onDelete: "SET NULL" });
ClassSection.belongsTo(Teacher, { foreignKey: "teacher_id" });

// Enrollments bind Student <-> ClassSection
Student.hasMany(Enrollment, { foreignKey: "student_id", onDelete: "RESTRICT" });
Enrollment.belongsTo(Student, { foreignKey: "student_id" });

ClassSection.hasMany(Enrollment, { foreignKey: "section_id", onDelete: "RESTRICT" });
Enrollment.belongsTo(ClassSection, { foreignKey: "section_id" });

Student.belongsToMany(ClassSection, {
  through: Enrollment,
  foreignKey: "student_id",
  otherKey: "section_id",
});
ClassSection.belongsToMany(Student, {
  through: Enrollment,
  foreignKey: "section_id",
  otherKey: "student_id",
});

// Assessments, ExamMarks & Attendance
ClassSection.hasMany(SectionAssessment, { foreignKey: "section_id", onDelete: "CASCADE" });
SectionAssessment.belongsTo(ClassSection, { foreignKey: "section_id" });

SectionAssessment.hasMany(ExamMark, { foreignKey: "assessment_id", onDelete: "CASCADE" });
ExamMark.belongsTo(SectionAssessment, { foreignKey: "assessment_id" });

Enrollment.hasMany(ExamMark, { foreignKey: "enrollment_id", onDelete: "RESTRICT" });
ExamMark.belongsTo(Enrollment, { foreignKey: "enrollment_id" });

Enrollment.hasMany(Attendance, { foreignKey: "enrollment_id", onDelete: "RESTRICT" });
Attendance.belongsTo(Enrollment, { foreignKey: "enrollment_id" });

// Per-Semester Academic Summary
Student.hasMany(TermAcademicSummary, { foreignKey: "student_id", onDelete: "RESTRICT" });
TermAcademicSummary.belongsTo(Student, { foreignKey: "student_id" });

AcademicTerm.hasMany(TermAcademicSummary, { foreignKey: "term_id", onDelete: "RESTRICT" });
TermAcademicSummary.belongsTo(AcademicTerm, { foreignKey: "term_id" });

export {
  sequelize,
  Role,
  College,
  Department,
  User,
  AcademicYear,
  AcademicTerm,
  Student,
  Teacher,
  Course,
  ClassSection,
  Enrollment,
  SectionAssessment,
  ExamMark,
  Attendance,
  TermAcademicSummary,
};
