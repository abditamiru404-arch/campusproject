//students controller
import { Student } from "../model/Student.js";
import { User } from "../model/User.js";
import { Role } from "../model/Role.js";
import { Course } from "../model/Course.js";
import bcrypt from "bcrypt";
import { sequelize } from "../config/db.js";
import { generateEnrollmentId } from "../services/generateEnrollmentId.js";
import {
  Attendance,
  College,
  CourseSection,
  Department,
  Enrollment,
  Faculty,
  Semester,
  SemesterResult,
  Subject,
  SubjectResult,
  SectionAssessment,
  SectionAssessmentMark,
} from "../model/index.js";

// Create a new student(admins only)
export const createStudent = async (req, res) => {
    const t = await sequelize.transaction(); //start transaction
    const student_id = await generateEnrollmentId(req.user.course_id);
    const course_id = req.user.course_id; //assign course_id from admin creating 
    try {
        const {
            // student_id,
            
            //class_id,
            name,
            dob,
            gender,
            email,
            admission_year,
            year_of_study,
        } = req.body;
        const course = await Course.findOne({ where: {course_id} });
        if (!course) {
            await t.rollback();
            return res.status(400).json({ message: "Invalid course_id" });
        }

        if (req.user.course_id !== course_id) {
            await t.rollback();
            return res.status(403).json({
                message: `You are not allowed to create students for course ${course_id}`
            });
        }

        // Get the role_id for 'Student'
        const studentRole = await Role.findOne({ where: { role_name: "Student" } });
        if (!studentRole) {
            await t.rollback();
            return res.status(400).json({ message: "Student role not found" });
        }

        //validation to require fields
        if (
            !student_id ||
            !course_id ||
            //  !class_id ||
            !name ||
            !dob ||
            !gender ||
            !email ||
            !admission_year ||
            !year_of_study
        ) {
            await t.rollback();
            return res.status(400).json({ message: "All fields are required" });
        }
        //validation to check if student_id & email already exists
        const existingStudent = await Student.findOne({ where: { student_id } });
        if (existingStudent) {
            return res.status(400).json({ message: "Student ID already exists" });
        }
        const existingEmail = await Student.findOne({ where: { email } });
        if (existingEmail) {
            return res.status(400).json({ message: "Email already exists" });
        }
        //validation for study year
        const validYears = ["FY", "SY", "TY", "LY"];
        if (!validYears.includes(year_of_study)) {
            await t.rollback();
            return res
                .status(400)
                .json({ message: "Year of study must be one of FY, SY, TY, LY" });
        }
        //validation for admission range
        if (admission_year < 2000 || admission_year > 2040) {
            await t.rollback();
            return res
                .status(400)
                .json({ message: "Admission year must be between 2000 and 2040" });
        }

        // Create a user for the student with a default password
        const defaultPassword = "password";
        const hashedPassword = await bcrypt.hash(defaultPassword, 10);
        const newUser = await User.create(
            {
                username: student_id,
                password: hashedPassword,
                role_id: studentRole.role_id,
                status: "active",
            },
            { transaction: t }
        );

        // Create the student record
        const newStudent = await Student.create(
            {
                student_id,
                user_id: newUser.user_id,
                course_id,
                //class_id,
                department_id: course.department_id,
                name,
                dob,
                gender,
                email,
                admission_year,
                year_of_study,
            },
            { transaction: t }
        );
        await t.commit();
        res.status(201).json({
            message: "Student created successfully",
            student: newStudent,
            login_info: {
                username: newUser.username,
                default_password: defaultPassword,
            },
        });
    } catch (error) {
        await t.rollback();
        console.error("Error creating student:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

// Get all students
export const getAllStudents = async (req, res) => {
    try {
        const students = await Student.findAll({
            where: { course_id: req.user.course_id },
            attributes: { exclude: ["createdAt", "updatedAt"] },
            include: [
                {
                    model: User,
                    attributes: ["status"]   // only fetch status from User table
                }
            ]
        });

        res.json(students);
    } catch (error) {
        console.error("Error fetching students:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

// Get a student by ID
export const getStudentById = async (req, res) => {
    try {
        const { id } = req.params;
        const lookup = isNaN(id) ? { student_id: id } : { id: Number(id) };
        const student = await Student.findOne({
            where: {
                ...lookup,
                course_id: req.user.course_id
            },
            attributes: {
                exclude: ["createdAt", "updatedAt"]
            }
        });
        if (!student) {
            return res.status(404).json({ message: "Student not found" });
        }
        res.json(student);
    } catch (error) {
        console.error("Error fetching student:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

// Update a student by ID (admins only)


export const updateStudentById = async (req, res) => {
  let t;

  try {
    t = await sequelize.transaction();

    const { id } = req.params;
    const {
      course_id,
      class_id,
      name,
      dob,
      gender,
      email,
      admission_year,
      year_of_study,
      password,
    } = req.body;

    if (
      !course_id &&
      !class_id &&
      !name &&
      !dob &&
      !gender &&
      !email &&
      !admission_year &&
      !year_of_study &&
      !password
    ) {
      await t.rollback();
      return res.status(400).json({
        message: "At least one field is required to update",
      });
    }

    // 🔎 Find student with User relation
    const lookup = isNaN(id) ? { student_id: id } : { id: Number(id) };
    const student = await Student.findOne({
      where: {
        ...lookup,
        course_id: req.user.course_id,
      },
      include: {
        model: User,
      },
      transaction: t,
    });

    if (!student) {
      await t.rollback();
      return res.status(404).json({
        message:
          "Student not found or you don't have access to update this student",
      });
    }

    // =========================
    // Update Student Table
    // =========================
    const updateStudentData = {};
    const allowedStudentFields = [
      "course_id",
      "class_id",
      "name",
      "dob",
      "gender",
      "admission_year",
      "year_of_study",
    ];

    for (const field of allowedStudentFields) {
      if (req.body[field] !== undefined) {
        updateStudentData[field] = req.body[field];
      }
    }

    if (Object.keys(updateStudentData).length > 0) {
      await student.update(updateStudentData, { transaction: t });
    }

    // =========================
    // Update User Table
    // =========================
    const updateUserData = {};

    if (email) {
      updateUserData.email = email;
    }

    if (password) {
      const hashedPassword = await bcrypt.hash(password, 10);
      updateUserData.password = hashedPassword;
    }

    if (Object.keys(updateUserData).length > 0 && student.User) {
      await student.User.update(updateUserData, { transaction: t });
    } else if (Object.keys(updateUserData).length > 0) {
      // User association doesn't exist; optionally create it or log warning
      console.warn("User association missing for student", student.student_id);
    }

    await t.commit();

    res.json({
      message: "Student updated successfully",
    });

  } catch (error) {
    if (t) await t.rollback();
    console.error("Error updating student:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};


// Delete a student by ID (admins only)
export const deleteStudentById = async (req, res) => {
    const t = await sequelize.transaction();
    try {
        const { id } = req.params;
        const lookup = isNaN(id) ? { student_id: id } : { id: Number(id) };
        const student = await Student.findOne({
            where: {
                ...lookup,
                course_id: req.user.course_id   // only delete if same course
            },
            transaction: t
        });

        if (!student) {
            await t.rollback();
            return res.status(403).json({
                success: false,
                message: "Access denied: You cannot delete students from another course (course filter applied)."
            });
        }

        await student.destroy({ transaction: t });
        const user = await User.findByPk(student.user_id, { transaction: t });
        if (user) {
            await user.destroy({ transaction: t });
        }

        await t.commit();
        return res.json({
            success: true,
            message: "Student and associated user deleted successfully"
        });
    } catch (error) {
        await t.rollback();
        console.error("Error deleting student:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};
export const activeInactiveFaculty = async (req, res) => {
  try {
    const { user_id } = req.params;

    const user = await User.findByPk(user_id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    // Toggle status correctly
    user.status = user.status === "active" ? "inactive" : "active";

    await user.save();

    return res.status(200).json({
      success: true,
      status: user.status,
      message: `User is now ${user.status}`
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

export const getMyStudentOverview = async (req, res) => {
  try {
    const student = await Student.findOne({
      where: { user_id: req.user.uid },
      attributes: [
        "student_id",
        "name",
        "email",
        "phone",
        "address",
        "department_id",
        "course_id",
        "year_of_study",
        "current_semester",
        "academic_status",
      ],
    });

    if (!student) {
      return res.status(404).json({ success: false, message: "Student profile not found" });
    }

    const deptId = student.department_id || student.course_id;
    const [department, activeSemester, enrollments, attendanceRows, semesterResults, recentGrades] =
      await Promise.all([
        deptId
          ? Department.findOne({
              where: { department_id: deptId },
              attributes: ["department_id", "department_name", "college_id"],
              include: [{ model: College, attributes: ["college_id", "college_name"], required: false }],
            })
          : null,
        Semester.findOne({
          where: { is_active: true },
          attributes: ["semester_id", "academic_year", "term", "start_date", "end_date", "add_drop_deadline"],
        }),
        Enrollment.findAll({
          where: { student_id: student.student_id, status: ["Enrolled", "Pending"] },
          include: [
            {
              model: CourseSection,
              include: [
                { model: Subject, attributes: ["subject_id", "subject_name", "credit"] },
                { model: Semester, attributes: ["semester_id", "academic_year", "term", "is_active"] },
                { model: Faculty, attributes: ["faculty_id", "name"] },
              ],
            },
          ],
          order: [["enrolled_at", "DESC"]],
        }),
        Attendance.findAll({
          where: { student_id: student.student_id },
          attributes: ["status"],
        }),
        SemesterResult.findAll({
          where: { student_id: student.student_id },
          // `semesterresults` has no semester_id column (see the model and the
          // schema dump) — the previous order crashed with "Unknown column".
          order: [["academic_year", "DESC"], ["semester", "DESC"]],
        }),
        SubjectResult.findAll({
          where: { student_id: student.student_id },
          include: [{ model: Subject, attributes: ["subject_id", "subject_name", "credit"], required: false }],
          order: [["id", "DESC"]],
          limit: 5,
        }),
      ]);

    const activeEnrollments = enrollments.filter(
      (e) => e.status === "Enrolled" && (!activeSemester || e.CourseSection?.semester_id === activeSemester.semester_id)
    );
    const registeredCredits = activeEnrollments.reduce(
      (sum, e) => sum + Number(e.CourseSection?.Subject?.credit || 0),
      0
    );

    const presentCount = attendanceRows.filter((a) => a.status === "Present" || a.status === "Late").length;
    const overallAttendancePct =
      attendanceRows.length > 0 ? Math.round((presentCount / attendanceRows.length) * 100) : 100;

    const latestGpa = semesterResults[0]?.cgpa ?? semesterResults[0]?.sgpa ?? null;

    return res.json({
      success: true,
      student,
      department,
      active_semester: activeSemester,
      summary: {
        registered_credits: registeredCredits,
        enrolled_courses: activeEnrollments.length,
        overall_attendance_pct: overallAttendancePct,
        cumulative_gpa: latestGpa !== null ? Number(latestGpa).toFixed(2) : "0.00",
      },
      enrollments: activeEnrollments,
      recent_grades: recentGrades,
    });
  } catch (error) {
    console.error("GetMyStudentOverview Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const updateMyStudentProfile = async (req, res) => {
  try {
    const student = await Student.findOne({ where: { user_id: req.user.uid } });
    if (!student) {
      return res.status(404).json({ success: false, message: "Student profile not found" });
    }

    const { phone, address } = req.body;
    await student.update({
      ...(phone !== undefined ? { phone: phone.trim() } : {}),
      ...(address !== undefined ? { address: address.trim() } : {}),
    });

    return res.json({
      success: true,
      message: "Contact details updated",
      data: { phone: student.phone, address: student.address },
    });
  } catch (error) {
    console.error("UpdateMyStudentProfile Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const getMyCourseAudit = async (req, res) => {
  try {
    const student = await Student.findOne({
      where: { user_id: req.user.uid },
      attributes: ["student_id", "name", "department_id", "course_id"],
    });
    if (!student) {
      return res.status(404).json({ success: false, message: "Student profile not found" });
    }

    const enrollments = await Enrollment.findAll({
      where: { student_id: student.student_id, status: ["Enrolled", "Completed"] },
      include: [
        {
          model: CourseSection,
          include: [
            { model: Subject, attributes: ["subject_id", "subject_name", "credit"] },
            { model: Semester, attributes: ["semester_id", "academic_year", "term", "is_active"] },
            { model: Faculty, attributes: ["faculty_id", "name"] },
          ],
        },
      ],
      order: [["enrolled_at", "DESC"]],
    });

    const sectionIds = enrollments.map((e) => e.section_id).filter(Boolean);
    const enrollmentIds = enrollments.map((e) => e.enrollment_id);

    const [assessments, marks, attendanceRows, subjectResults] = await Promise.all([
      sectionIds.length
        ? SectionAssessment.findAll({
            where: { section_id: sectionIds },
            order: [["assessment_id", "ASC"]],
          })
        : [],
      enrollmentIds.length
        ? SectionAssessmentMark.findAll({
            where: { enrollment_id: enrollmentIds },
          })
        : [],
      Attendance.findAll({
        where: { student_id: student.student_id },
        attributes: ["subject_id", "class_id", "status"],
      }),
      SubjectResult.findAll({
        where: { student_id: student.student_id },
      }),
    ]);

    const markMap = new Map();
    for (const m of marks) {
      markMap.set(`${m.assessment_id}:${m.enrollment_id}`, m);
    }

    const auditCourses = enrollments.map((enr) => {
      const sec = enr.CourseSection;
      const secAssessments = assessments.filter((a) => a.section_id === enr.section_id);
      let weightedTotal = 0;
      let evaluatedWeight = 0;

      const assessmentDetails = secAssessments.map((a) => {
        const m = markMap.get(`${a.assessment_id}:${enr.enrollment_id}`);
        const score = m !== undefined ? Number(m.score) : null;
        const maxScore = Number(a.max_score);
        const weight = Number(a.weight_percentage);
        if (score !== null && maxScore > 0) {
          weightedTotal += (score / maxScore) * weight;
          evaluatedWeight += weight;
        }
        return {
          assessment_id: a.assessment_id,
          title: a.title,
          max_score: maxScore,
          weight_percentage: weight,
          score,
          remarks: m?.remarks || null,
        };
      });

      const classId = `SEC_${enr.section_id}`;
      const stuAtt = attendanceRows.filter(
        (a) => a.class_id === classId || a.subject_id === sec?.subject_id
      );
      const presentCount = stuAtt.filter((a) => a.status === "Present" || a.status === "Late").length;
      const attendancePct = stuAtt.length > 0 ? Math.round((presentCount / stuAtt.length) * 100) : 100;

      const officialResult = subjectResults.find((r) => r.subject_id === sec?.subject_id);
      const pct = evaluatedWeight > 0 ? Number(weightedTotal.toFixed(2)) : officialResult?.percentage ?? null;

      return {
        enrollment_id: enr.enrollment_id,
        section_id: enr.section_id,
        section_code: sec?.section_code,
        subject_id: sec?.Subject?.subject_id || sec?.subject_id,
        subject_name: sec?.Subject?.subject_name || sec?.subject_id,
        credit: sec?.Subject?.credit || 0,
        instructor_name: sec?.Faculty?.name || "TBA",
        semester_id: sec?.semester_id,
        semester: sec?.Semester || null,
        status: enr.status,
        attendance_pct: attendancePct,
        assessments: assessmentDetails,
        evaluated_weight: Number(evaluatedWeight.toFixed(2)),
        weighted_score: pct,
        letter_grade:
          officialResult?.grade ||
          (pct !== null
            ? pct >= 90
              ? "A+"
              : pct >= 85
                ? "A"
                : pct >= 80
                  ? "A-"
                  : pct >= 75
                    ? "B+"
                    : pct >= 70
                      ? "B"
                      : pct >= 65
                        ? "B-"
                        : pct >= 60
                          ? "C+"
                          : pct >= 50
                            ? "C"
                            : pct >= 40
                              ? "D"
                              : "F"
            : "In Progress"),
      };
    });

    return res.json({
      success: true,
      student,
      courses: auditCourses,
    });
  } catch (error) {
    console.error("GetMyCourseAudit Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};