import bcrypt from "bcrypt";
import {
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
} from "../models/index.js";

export const seedPhase1 = async ({
  sync = true,
  password = process.env.DEV_SEED_PASSWORD || "Password@123",
} = {}) => {
  if (sync) await sequelize.sync();

  const passwordHash = await bcrypt.hash(password, 10);

  return sequelize.transaction(async (t) => {
    // 1. Roles
    const roleDefs = [
      { role_name: "admin", description: "System Administrator (university-wide governance)" },
      { role_name: "central_registrar", description: "Central Registrar (university-wide academic records)" },
      { role_name: "college_registrar", description: "College Registrar (single-college scope)" },
      { role_name: "department_head", description: "Department Head (single-department scope)" },
      { role_name: "faculty", description: "Subject Teacher / Instructor (assigned sections)" },
      { role_name: "student", description: "Student (self-service academic records)" },
    ];
    const roles = {};
    for (const def of roleDefs) {
      const [r] = await Role.findOrCreate({
        where: { role_name: def.role_name },
        defaults: def,
        transaction: t,
      });
      roles[def.role_name] = r;
    }

    // 2. Colleges
    const [hit] = await College.findOrCreate({
      where: { college_code: "HIT" },
      defaults: {
        college_code: "HIT",
        college_name: "Haramaya Institute of Technology",
        description: "Engineering & Technology Programs",
        is_active: true,
      },
      transaction: t,
    });

    const [cci] = await College.findOrCreate({
      where: { college_code: "CCI" },
      defaults: {
        college_code: "CCI",
        college_name: "College of Electrical and Computer Engineering",
        description: "Electrical and Computer Engineering Programs",
        is_active: true,
      },
      transaction: t,
    });
    if (cci.college_name !== "College of Electrical and Computer Engineering") {
      await cci.update(
        {
          college_name: "College of Electrical and Computer Engineering",
          description: "Electrical and Computer Engineering Programs",
        },
        { transaction: t }
      );
    }

    // 3. Departments
    const [eceg] = await Department.findOrCreate({
      where: { college_id: hit.college_id, department_code: "ECEG" },
      defaults: {
        college_id: hit.college_id,
        department_code: "ECEG",
        department_name: "Electrical and Computer Engineering",
        is_active: true,
      },
      transaction: t,
    });

    const [se] = await Department.findOrCreate({
      where: { college_id: cci.college_id, department_code: "SE" },
      defaults: {
        college_id: cci.college_id,
        department_code: "SE",
        department_name: "Software Engineering",
        is_active: true,
      },
      transaction: t,
    });

    // 4. Academic Years & Terms (Multi-Year Lifecycle)
    const [ay2526] = await AcademicYear.findOrCreate({
      where: { year_label: "2025-2026" },
      defaults: {
        year_label: "2025-2026",
        start_date: "2025-09-15",
        end_date: "2026-06-30",
        is_current: false,
      },
      transaction: t,
    });

    const [ay2627] = await AcademicYear.findOrCreate({
      where: { year_label: "2026-2027" },
      defaults: {
        year_label: "2026-2027",
        start_date: "2026-09-14",
        end_date: "2027-06-30",
        is_current: true,
      },
      transaction: t,
    });

    const [term2526S1] = await AcademicTerm.findOrCreate({
      where: { academic_year_id: ay2526.academic_year_id, term_number: 1 },
      defaults: {
        academic_year_id: ay2526.academic_year_id,
        term_name: "Semester I",
        term_number: 1,
        start_date: "2025-09-15",
        end_date: "2026-01-30",
        registration_open: false,
        is_active: false,
        status: "closed",
      },
      transaction: t,
    });

    const [term2627S1] = await AcademicTerm.findOrCreate({
      where: { academic_year_id: ay2627.academic_year_id, term_number: 1 },
      defaults: {
        academic_year_id: ay2627.academic_year_id,
        term_name: "Semester I",
        term_number: 1,
        start_date: "2026-09-14",
        end_date: "2027-01-31",
        registration_open: true,
        is_active: true,
        status: "active",
      },
      transaction: t,
    });

    await AcademicTerm.findOrCreate({
      where: { academic_year_id: ay2627.academic_year_id, term_number: 2 },
      defaults: {
        academic_year_id: ay2627.academic_year_id,
        term_name: "Semester II",
        term_number: 2,
        start_date: "2027-02-15",
        end_date: "2027-06-30",
        registration_open: false,
        is_active: false,
        status: "upcoming",
      },
      transaction: t,
    });

    // 5. Users (with Role-Consistent Scope)
    const ensureUser = async (attrs) => {
      const [u, created] = await User.findOrCreate({
        where: { username: attrs.username },
        defaults: attrs,
        transaction: t,
      });
      if (!created) await u.update(attrs, { transaction: t });
      return u;
    };

    await ensureUser({
      username: "sis_admin",
      email: "admin@haramaya.edu.et",
      password_hash: passwordHash,
      full_name: "System Administrator",
      role_id: roles.admin.role_id,
    });

    await ensureUser({
      username: "sis_central_reg",
      email: "central.reg@haramaya.edu.et",
      password_hash: passwordHash,
      full_name: "Central Registrar Officer",
      role_id: roles.central_registrar.role_id,
    });

    await ensureUser({
      username: "sis_hit_reg",
      email: "hit.reg@haramaya.edu.et",
      password_hash: passwordHash,
      full_name: "HIT College Registrar",
      role_id: roles.college_registrar.role_id,
      college_id: hit.college_id,
    });

    const deptHeadUser = await ensureUser({
      username: "sis_eceg_head",
      email: "eceg.head@haramaya.edu.et",
      password_hash: passwordHash,
      full_name: "Dr. Abebe Bekele",
      role_id: roles.department_head.role_id,
      department_id: eceg.department_id,
    });

    const facultyUser = await ensureUser({
      username: "sis_fac_01",
      email: "dawit.tadesse@haramaya.edu.et",
      password_hash: passwordHash,
      full_name: "Dawit Tadesse",
      role_id: roles.faculty.role_id,
      department_id: eceg.department_id,
    });

    const studentUser = await ensureUser({
      username: "sis_stu_01",
      email: "meron.alemu@haramaya.edu.et",
      password_hash: passwordHash,
      full_name: "Meron Alemu",
      role_id: roles.student.role_id,
      department_id: eceg.department_id,
    });

    // 6. Teachers & Students
    const [teacher] = await Teacher.findOrCreate({
      where: { staff_code: "STF-HIT-001" },
      defaults: {
        user_id: facultyUser.user_id,
        department_id: eceg.department_id,
        staff_code: "STF-HIT-001",
        academic_rank: "Assistant Professor",
        is_active: true,
      },
      transaction: t,
    });

    await Teacher.findOrCreate({
      where: { staff_code: "STF-HIT-002" },
      defaults: {
        user_id: deptHeadUser.user_id,
        department_id: eceg.department_id,
        staff_code: "STF-HIT-002",
        academic_rank: "Associate Professor",
        is_active: true,
      },
      transaction: t,
    });

    const [student] = await Student.findOrCreate({
      where: { student_number: "HIT/UG/001/18" },
      defaults: {
        user_id: studentUser.user_id,
        department_id: eceg.department_id,
        admission_year_id: ay2526.academic_year_id,
        student_number: "HIT/UG/001/18",
        current_year_level: 2,
        current_semester_number: 3,
        enrollment_status: "active",
      },
      transaction: t,
    });

    // 7. Courses (with Prerequisite)
    const [cIntro] = await Course.findOrCreate({
      where: { course_code: "ECEG-2101" },
      defaults: {
        department_id: eceg.department_id,
        course_code: "ECEG-2101",
        course_title: "Data Structures and Algorithms",
        credit_hours: 3.0,
        is_active: true,
      },
      transaction: t,
    });

    const [cDb] = await Course.findOrCreate({
      where: { course_code: "ECEG-5162" },
      defaults: {
        department_id: eceg.department_id,
        course_code: "ECEG-5162",
        course_title: "Database Systems",
        credit_hours: 3.0,
        prerequisite_course_id: cIntro.course_id,
        is_active: true,
      },
      transaction: t,
    });

    await Course.findOrCreate({
      where: { course_code: "SE-3101" },
      defaults: {
        department_id: se.department_id,
        course_code: "SE-3101",
        course_title: "Software Engineering Principles",
        credit_hours: 3.0,
        is_active: true,
      },
      transaction: t,
    });

    // 8. ClassSections (Historical Closed Term + Active Term for Retake History)
    const [histSection] = await ClassSection.findOrCreate({
      where: {
        course_id: cIntro.course_id,
        term_id: term2526S1.term_id,
        section_code: "Sec A",
      },
      defaults: {
        course_id: cIntro.course_id,
        term_id: term2526S1.term_id,
        teacher_id: teacher.teacher_id,
        section_code: "Sec A",
        capacity: 50,
        enrolled_count: 1,
        schedule_days: "Mon/Wed",
        start_time: "08:30:00",
        end_time: "10:00:00",
        room_location: "HIT-B1-102",
      },
      transaction: t,
    });

    const [retakeSection] = await ClassSection.findOrCreate({
      where: {
        course_id: cIntro.course_id,
        term_id: term2627S1.term_id,
        section_code: "Sec A",
      },
      defaults: {
        course_id: cIntro.course_id,
        term_id: term2627S1.term_id,
        teacher_id: teacher.teacher_id,
        section_code: "Sec A",
        capacity: 50,
        enrolled_count: 1,
        schedule_days: "Tue/Thu",
        start_time: "10:30:00",
        end_time: "12:00:00",
        room_location: "HIT-B2-204",
      },
      transaction: t,
    });

    await ClassSection.findOrCreate({
      where: {
        course_id: cDb.course_id,
        term_id: term2627S1.term_id,
        section_code: "Sec A",
      },
      defaults: {
        course_id: cDb.course_id,
        term_id: term2627S1.term_id,
        teacher_id: teacher.teacher_id,
        section_code: "Sec A",
        capacity: 45,
        enrolled_count: 0,
        schedule_days: "Mon/Wed",
        start_time: "14:00:00",
        end_time: "15:30:00",
        room_location: "HIT-B2-301",
      },
      transaction: t,
    });

    // 9. Multi-Semester Enrollments (Past Failed Attempt + Current Retake)
    const [pastEnrollment] = await Enrollment.findOrCreate({
      where: { student_id: student.student_id, section_id: histSection.section_id },
      defaults: {
        student_id: student.student_id,
        section_id: histSection.section_id,
        enrollment_status: "failed",
        letter_grade: "F",
        grade_points: 0.0,
      },
      transaction: t,
    });

    const [activeEnrollment] = await Enrollment.findOrCreate({
      where: { student_id: student.student_id, section_id: retakeSection.section_id },
      defaults: {
        student_id: student.student_id,
        section_id: retakeSection.section_id,
        enrollment_status: "enrolled",
      },
      transaction: t,
    });

    // 10. Assessments, Marks & Attendance
    const [midterm] = await SectionAssessment.findOrCreate({
      where: { section_id: retakeSection.section_id, title: "Midterm Exam" },
      defaults: {
        section_id: retakeSection.section_id,
        title: "Midterm Exam",
        max_score: 30.0,
        weight_percentage: 30.0,
        due_date: "2026-11-15",
      },
      transaction: t,
    });

    await ExamMark.findOrCreate({
      where: { assessment_id: midterm.assessment_id, enrollment_id: activeEnrollment.enrollment_id },
      defaults: {
        assessment_id: midterm.assessment_id,
        enrollment_id: activeEnrollment.enrollment_id,
        score: 26.5,
        remarks: "Strong improvement on retake",
      },
      transaction: t,
    });

    await Attendance.findOrCreate({
      where: { enrollment_id: activeEnrollment.enrollment_id, session_date: "2026-10-01" },
      defaults: {
        enrollment_id: activeEnrollment.enrollment_id,
        session_date: "2026-10-01",
        status: "present",
      },
      transaction: t,
    });

    // 11. Historical Term Academic Summary
    await TermAcademicSummary.findOrCreate({
      where: { student_id: student.student_id, term_id: term2526S1.term_id },
      defaults: {
        student_id: student.student_id,
        term_id: term2526S1.term_id,
        registered_credits: 3.0,
        earned_credits: 0.0,
        semester_gpa: 0.0,
        cumulative_gpa: 0.0,
        academic_standing: "academic_warning",
      },
      transaction: t,
    });

    return { pastEnrollmentId: pastEnrollment.enrollment_id, activeEnrollmentId: activeEnrollment.enrollment_id };
  });
};

if (process.argv[1]?.endsWith("seedPhase1.js")) {
  seedPhase1()
    .then((res) => {
      console.log("Phase 1 3NF schema seeded successfully:", res);
      process.exit(0);
    })
    .catch((err) => {
      console.error("Phase 1 seed failed:", err);
      process.exit(1);
    });
}
