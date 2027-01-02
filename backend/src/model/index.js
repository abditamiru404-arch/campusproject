// Import Sequelize instance
import { sequelize } from '../config/db.js';

// Import all models
import { Role } from './Role.js';
import { User } from './User.js';
import { Department } from './Department.js';
import { Faculty } from './Faculty.js';
import { Student } from './Student.js';
import { Course } from './Course.js';
import { Subject } from './Subject.js';
import { Class } from './Class.js';
import { Timetable } from './Timetable.js';
import { Attendance } from './Attendance.js';
import { Result } from './Result.js';
import { SessionPlanning } from './SessionPlanning.js';
import { Notification } from './Notification.js';
import { Feedback } from './Feedback.js';
import { StudentPersonalDetails } from './StudentPersonalDetails.js';
import { EmployeePersonalDetails } from './EmployeePersonalDetails.js';
import { Admin } from './Admin.js';
import { FeatureFlag } from './FeatureFlag.js';
import { FeeStructure } from './FeeStructure.js';
import { StudentFee } from './StudentFees.js';
import { FeePayment } from './FeePayment.js';
import {Event} from './Event.js';
import { Exam } from './Exam.js';
import { Backlog } from './Backlog.js';
import { BacklogAttempt } from './BacklogAttempts.js';
import { SemesterResult } from './SemesterResult.js';
import { StudentMarks } from './StudentMarks.js';
import { SubjectComponent } from './SubjectComponent.js';
import { SubjectResult } from './SubjectResult.js';
import { LearningMaterial } from './LearningMaterial.js';

import { ExamTimetable } from './ExamTimetable.js';
import { Semester } from './Semester.js';
import { CourseSection } from './CourseSection.js';
import { Enrollment } from './Enrollment.js';
import { SubjectPrerequisite } from './SubjectPrerequisite.js';
import { College } from './College.js';
import { Registrar } from './Registrar.js';
import { AuditLog } from './AuditLog.js';
import { SectionAssessment } from './SectionAssessment.js';
import { SectionAssessmentMark } from './SectionAssessmentMark.js';
import { CostSharingAgreement } from './CostSharingAgreement.js';

/* =====================================================
   BASIC RELATIONSHIPS
===================================================== */

// Role ↔ User
Role.hasMany(User, { foreignKey: 'role_id', sourceKey: 'role_id' });
User.belongsTo(Role, { foreignKey: 'role_id', targetKey: 'role_id' });

// User ↔ Faculty
User.hasMany(Faculty, { foreignKey: 'user_id', sourceKey: 'user_id' });
Faculty.belongsTo(User, { foreignKey: 'user_id', targetKey: 'user_id' });

// User ↔ Student
User.hasMany(Student, { foreignKey: 'user_id', sourceKey: 'user_id' });
Student.belongsTo(User, { foreignKey: 'user_id', targetKey: 'user_id' });

// Student ↔ CostSharingAgreement
Student.hasMany(CostSharingAgreement, {
  foreignKey: 'student_id',
  sourceKey: 'student_id',
  as: 'costSharingAgreements',
});
CostSharingAgreement.belongsTo(Student, {
  foreignKey: 'student_id',
  targetKey: 'student_id',
  as: 'student',
});

// Department ↔ Course
Department.hasMany(Course, { foreignKey: 'department_id', sourceKey: 'department_id' });
Course.belongsTo(Department, { foreignKey: 'department_id', targetKey: 'department_id' });

// Course ↔ Student
Course.hasMany(Student, { foreignKey: 'course_id', sourceKey: 'course_id' });
Student.belongsTo(Course, { foreignKey: 'course_id', targetKey: 'course_id' });
// Faculty ↔ Subject
//Faculty.hasMany(Subject, { foreignKey: 'faculty_id' ,sourceKey:'faculty_id'});
//Subject.belongsTo(Faculty, { foreignKey: 'faculty_id',targetKey:'faculty_id' });


// Course ↔ Subject
Course.hasMany(Subject, { foreignKey: 'course_id', sourceKey: 'course_id' });
Subject.belongsTo(Course, { foreignKey: 'course_id', targetKey: 'course_id' });

// Faculty ↔ Subject
//Faculty.hasMany(Subject, { foreignKey: 'faculty_id', sourceKey: 'faculty_id' });
//Subject.belongsTo(Faculty, { foreignKey: 'faculty_id', targetKey: 'faculty_id' });

// Course ↔ Class
Course.hasMany(Class, { foreignKey: 'course_id', sourceKey: 'course_id' });
Class.belongsTo(Course, { foreignKey: 'course_id', targetKey: 'course_id' });

//events belong to course
Course.hasMany(Event, {
  foreignKey: "course_id",
  sourceKey: "course_id",
});

Event.belongsTo(Course, {
  foreignKey: "course_id",
  targetKey: "course_id",
});

/* =====================================================
   CLASS RELATIONSHIPS
===================================================== */

// Class ↔ Faculty (Mentor)
Class.belongsTo(Faculty, {
  foreignKey: "mentor_id",
  targetKey: "faculty_id"
});
Faculty.hasMany(Class, {
  foreignKey: "mentor_id",
  sourceKey: "faculty_id"
});

/* =====================================================
   STUDENT RELATED
===================================================== */

// Student ↔ Attendance
Student.hasMany(Attendance, {
  foreignKey: 'student_id',
  sourceKey: 'student_id'
});
Attendance.belongsTo(Student, {
  foreignKey: 'student_id',
  targetKey: 'student_id'
});

// Student ↔ Result
Student.hasMany(Result, {
  foreignKey: 'student_id',
  sourceKey: 'student_id'
});
Result.belongsTo(Student, {
  foreignKey: 'student_id',
  targetKey: 'student_id'
});

// Student ↔ Feedback
Student.hasMany(Feedback, {
  foreignKey: 'student_id',
  sourceKey: 'student_id'
});
Feedback.belongsTo(Student, {
  foreignKey: 'student_id',
  targetKey: 'student_id'
});

// Student ↔ Personal Details
Student.hasOne(StudentPersonalDetails, {
  foreignKey: 'student_id',
  sourceKey: 'student_id'
});
StudentPersonalDetails.belongsTo(Student, {
  foreignKey: 'student_id',
  targetKey: 'student_id'
});

/* =====================================================
   ATTENDANCE MODULE
===================================================== */

// Attendance ↔ Subject
Attendance.belongsTo(Subject, {
  foreignKey: "subject_id",
  targetKey: "subject_id"   // ✅ correct
});

Subject.hasMany(Attendance, {
  foreignKey: "subject_id",
  sourceKey: "subject_id"   // ✅ correct
});

// Timetable ↔ Subject
Subject.hasMany(Timetable, {
  foreignKey: "subject_id",
  sourceKey: "subject_id"
});

Timetable.belongsTo(Subject, {
  foreignKey: "subject_id",
  targetKey: "subject_id"
});




// Attendance ↔ Faculty (who marked attendance)
Attendance.belongsTo(Faculty, {
  foreignKey: "faculty_id",
  targetKey: "faculty_id"
});
Faculty.hasMany(Attendance, {
  foreignKey: "faculty_id",
  sourceKey: "faculty_id"
});

/* =====================================================
   FEE MODULE
===================================================== */

// Student ↔ StudentFee
Student.hasMany(StudentFee, {
  foreignKey: "student_id",
  sourceKey: "student_id"
});
StudentFee.belongsTo(Student, {
  foreignKey: "student_id",
  targetKey: "student_id"
});

// FeeStructure ↔ StudentFee
FeeStructure.hasMany(StudentFee, {
  foreignKey: "fee_structure_id",
  sourceKey: "id"
});
StudentFee.belongsTo(FeeStructure, {
  foreignKey: "fee_structure_id",
  targetKey: "id"
});

// Student ↔ FeePayment
Student.hasMany(FeePayment, {
  foreignKey: "student_id",
  sourceKey: "student_id"
});
FeePayment.belongsTo(Student, {
  foreignKey: "student_id",
  targetKey: "student_id"
});

// FeeStructure ↔ FeePayment
FeeStructure.hasMany(FeePayment, {
  foreignKey: "fee_structure_id",
  sourceKey: "id"
});
FeePayment.belongsTo(FeeStructure, {
  foreignKey: "fee_structure_id",
  targetKey: "id"
});
Student.belongsTo(Class, {
  foreignKey: 'class_pk'
});
Class.hasMany(Student, {
  foreignKey: 'class_pk'
});

//timetable -> class
Class.hasMany(Timetable, {
  foreignKey: "class_pk",
  sourceKey: "id"
});

Timetable.belongsTo(Class, {
  foreignKey: "class_pk",
  targetKey: "id"
});

/* =====================================================
   EXAM MODULE
===================================================== */

StudentMarks.belongsTo(Exam, { foreignKey: 'exam_id' });
StudentMarks.belongsTo(SubjectComponent, { foreignKey: 'component_id' });

SubjectResult.belongsTo(Exam, { foreignKey: 'exam_id' });

SemesterResult.belongsTo(Exam, { foreignKey: 'exam_id' });
SemesterResult.belongsTo(Student, { foreignKey: 'student_id', targetKey: 'student_id' });
Student.hasMany(SemesterResult, { foreignKey: 'student_id', sourceKey: 'student_id' });

Backlog.belongsTo(Student, { foreignKey: 'student_id', targetKey: 'student_id' });
Student.hasMany(Backlog, { foreignKey: 'student_id', sourceKey: 'student_id' });

Backlog.belongsTo(Subject, { foreignKey: 'subject_id', targetKey: 'subject_id' });
Subject.hasMany(Backlog, { foreignKey: 'subject_id', sourceKey: 'subject_id' });

Backlog.belongsTo(Exam, { as: 'FirstFailedExam', foreignKey: 'first_failed_exam_id', targetKey: 'exam_id' });
Backlog.belongsTo(Exam, { as: 'ClearedExam', foreignKey: 'cleared_exam_id', targetKey: 'exam_id' });
Exam.hasMany(Backlog, { foreignKey: 'first_failed_exam_id', sourceKey: 'exam_id' });

Backlog.hasMany(BacklogAttempt, { foreignKey: 'backlog_id', sourceKey: 'backlog_id' });
BacklogAttempt.belongsTo(Backlog, { foreignKey: 'backlog_id', targetKey: 'backlog_id' });
BacklogAttempt.belongsTo(Exam, { foreignKey: 'exam_id', targetKey: 'exam_id' });

// Timetable → Faculty
Timetable.belongsTo(Faculty, {
  foreignKey: "faculty_id",
  targetKey: "faculty_id"
});

// Timetable → Subject
Timetable.belongsTo(Subject, {
  foreignKey: "subject_id",
  targetKey: "subject_id"
});

// LearningMaterial ↔ Subject
LearningMaterial.belongsTo(Subject, { foreignKey: 'subject_id', targetKey: 'subject_id' });
Subject.hasMany(LearningMaterial, { foreignKey: 'subject_id', sourceKey: 'subject_id' });

// LearningMaterial ↔ Faculty
LearningMaterial.belongsTo(Faculty, { foreignKey: 'faculty_id', targetKey: 'faculty_id' });
Faculty.hasMany(LearningMaterial, { foreignKey: 'faculty_id', sourceKey: 'faculty_id' });

// LearningMaterial ↔ Class
LearningMaterial.belongsTo(Class, { foreignKey: 'class_pk', targetKey: 'id' });
Class.hasMany(LearningMaterial, { foreignKey: 'class_pk', sourceKey: 'id' });

// LearningMaterial ↔ Course
LearningMaterial.belongsTo(Course, { foreignKey: 'course_id', targetKey: 'course_id' });
Course.hasMany(LearningMaterial, { foreignKey: 'course_id', sourceKey: 'course_id' });



Exam.hasMany(ExamTimetable, {
  foreignKey: "exam_id"
});

ExamTimetable.belongsTo(Exam, {
  foreignKey: "exam_id"
});


ExamTimetable.belongsTo(Subject, {
  foreignKey: "subject_id",
  targetKey: "subject_id"
});

Subject.hasMany(ExamTimetable, {
  foreignKey: "subject_id",
  sourceKey: "subject_id"
});

// SubjectResult ↔ Subject
SubjectResult.belongsTo(Subject, { foreignKey: 'subject_id', targetKey: 'subject_id' });
Subject.hasMany(SubjectResult, { foreignKey: 'subject_id', sourceKey: 'subject_id' });

//subject to class
SessionPlanning.belongsTo(Subject, {
    foreignKey: "subject_id",
    targetKey: "subject_id",
});

SessionPlanning.belongsTo(Class, {
    foreignKey: "class_pk",     // OR "class_id" if that's your column
     
});

Student.hasMany(StudentMarks, {
  foreignKey: "student_id",
  sourceKey: "student_id"
});

Student.hasMany(SubjectResult, {
  foreignKey: "student_id",
  sourceKey: "student_id"
});



// `admins.course_id` / `faculties.course_id` hold the course *business key*
// ("CRS001"), not `courses.id`. The production schema declares the FK against
// `courses.course_id` (`CONSTRAINT admins_ibfk_2 ...`). Without the explicit
// targetKey Sequelize joins on `courses.id`, so `include: Course` silently
// returned null and a model-generated schema created the wrong constraint.
Admin.belongsTo(Course, {
  foreignKey: "course_id",
  targetKey: "course_id"
});

Course.hasMany(Admin, {
  foreignKey: "course_id",
  sourceKey: "course_id"
});

Faculty.belongsTo(Course, {
  foreignKey: "course_id",
  targetKey: "course_id"
});

Course.hasMany(Faculty, {
  foreignKey: "course_id",
  sourceKey: "course_id"
});

/* =====================================================
   SIS 3NF: SEMESTERS, SECTIONS, ENROLLMENTS, PREREQUISITES
===================================================== */

// Semester <-> CourseSection
Semester.hasMany(CourseSection, { foreignKey: "semester_id", sourceKey: "semester_id" });
CourseSection.belongsTo(Semester, { foreignKey: "semester_id", targetKey: "semester_id" });

// Subject <-> CourseSection
Subject.hasMany(CourseSection, { foreignKey: "subject_id", sourceKey: "subject_id" });
CourseSection.belongsTo(Subject, { foreignKey: "subject_id", targetKey: "subject_id" });

// Faculty <-> CourseSection
Faculty.hasMany(CourseSection, { foreignKey: "faculty_id", sourceKey: "faculty_id" });
CourseSection.belongsTo(Faculty, { foreignKey: "faculty_id", targetKey: "faculty_id" });

// Student <-> Enrollment <-> CourseSection
Student.hasMany(Enrollment, { foreignKey: "student_id", sourceKey: "student_id" });
Enrollment.belongsTo(Student, { foreignKey: "student_id", targetKey: "student_id" });

CourseSection.hasMany(Enrollment, { foreignKey: "section_id", sourceKey: "section_id" });
Enrollment.belongsTo(CourseSection, { foreignKey: "section_id", targetKey: "section_id" });

// Subject <-> SubjectPrerequisite (Self-referencing M:N)
Subject.hasMany(SubjectPrerequisite, { as: "Prerequisites", foreignKey: "subject_id", sourceKey: "subject_id" });
SubjectPrerequisite.belongsTo(Subject, { as: "Subject", foreignKey: "subject_id", targetKey: "subject_id" });
SubjectPrerequisite.belongsTo(Subject, { as: "PrerequisiteSubject", foreignKey: "prerequisite_subject_id", targetKey: "subject_id" });

// Department <-> Faculty (Department Head)
Department.belongsTo(Faculty, { as: "DepartmentHead", foreignKey: "head_faculty_id", targetKey: "faculty_id" });

// College <-> Department
College.hasMany(Department, { foreignKey: "college_id", sourceKey: "college_id" });
Department.belongsTo(College, { foreignKey: "college_id", targetKey: "college_id" });

// College <-> Faculty (Dean)
College.belongsTo(Faculty, { as: "Dean", foreignKey: "dean_faculty_id", targetKey: "faculty_id" });

// User <-> Registrar <-> College
User.hasOne(Registrar, { foreignKey: "user_id", sourceKey: "user_id" });
Registrar.belongsTo(User, { foreignKey: "user_id", targetKey: "user_id" });

College.hasMany(Registrar, { foreignKey: "college_id", sourceKey: "college_id" });
Registrar.belongsTo(College, { foreignKey: "college_id", targetKey: "college_id" });

// CourseSection <-> SectionAssessment <-> SectionAssessmentMark <-> Enrollment
CourseSection.hasMany(SectionAssessment, { foreignKey: "section_id", sourceKey: "section_id" });
SectionAssessment.belongsTo(CourseSection, { foreignKey: "section_id", targetKey: "section_id" });

SectionAssessment.hasMany(SectionAssessmentMark, { foreignKey: "assessment_id", sourceKey: "assessment_id" });
SectionAssessmentMark.belongsTo(SectionAssessment, { foreignKey: "assessment_id", targetKey: "assessment_id" });

Enrollment.hasMany(SectionAssessmentMark, { foreignKey: "enrollment_id", sourceKey: "enrollment_id" });
SectionAssessmentMark.belongsTo(Enrollment, { foreignKey: "enrollment_id", targetKey: "enrollment_id" });

/* =====================================================
   EXPORT
===================================================== */

export {
  sequelize,
  Role,
  User,
  Department,
  Faculty,
  Student,
  Course,
  Subject,
  Class,
  Timetable,
  Attendance,
  Result,
  SessionPlanning,
  Notification,
  Feedback,
  StudentPersonalDetails,
  EmployeePersonalDetails,
  Admin,
  FeatureFlag,
  FeeStructure,
  StudentFee,
  FeePayment,
  Exam,
  Backlog,
  BacklogAttempt,
  SemesterResult,
  StudentMarks,
  SubjectComponent,
  SubjectResult,
  ExamTimetable,
  LearningMaterial,
  Event,
  Semester,
  CourseSection,
  Enrollment,
  SubjectPrerequisite,
  College,
  Registrar,
  AuditLog,
  SectionAssessment,
  SectionAssessmentMark,
  CostSharingAgreement,
};
