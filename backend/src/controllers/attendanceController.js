import { Attendance } from "../model/Attendance.js";
import { sequelize } from "../config/db.js";
import { Student } from "../model/Student.js";
import { Subject } from "../model/Subject.js";
import { Timetable } from "../model/Timetable.js";
import { Class } from "../model/Class.js";
import { Sequelize } from "sequelize";
import { Faculty } from "../model/Faculty.js";
import { CourseSection } from "../model/CourseSection.js";
import { Enrollment } from "../model/Enrollment.js";
import { isAdminUser, isFacultyUser } from "../middleware/scopeMiddleware.js";

const isAdmin = isAdminUser;

const sectionIdFromClass = (classId) => {
  const match = String(classId || "").match(/^SEC_(\d+)$/);
  return match ? Number(match[1]) : null;
};

/**
 * Return the faculty profile only when the user may manage this class/subject.
 * Admin is university-wide; faculty must have a section or timetable assignment.
 */
const getAttendanceAccess = async (user, classId, subjectId, transaction = null) => {
  const tx = transaction ? { transaction } : {};
  if (!classId || !subjectId) {
    return { allowed: false, faculty: null, status: 400 };
  }
  if (isAdmin(user)) return { allowed: true, faculty: null, status: 200 };
  if (!isFacultyUser(user)) return { allowed: false, faculty: null, status: 403 };

  const faculty = await Faculty.findOne({ where: { user_id: user.uid }, ...tx });
  if (!faculty) return { allowed: false, faculty: null, status: 404 };

  const sectionId = sectionIdFromClass(classId);
  if (String(classId).startsWith("SEC_") && !sectionId) {
    return { allowed: false, faculty: null, status: 400 };
  }

  let assigned = false;
  if (sectionId) {
    const section = await CourseSection.findOne({
      where: {
        section_id: sectionId,
        subject_id: subjectId,
        faculty_id: faculty.faculty_id,
      },
      ...tx,
    });
    assigned = Boolean(section);
  } else {
    const assignment = await Timetable.findOne({
      where: {
        faculty_id: faculty.faculty_id,
        class_pk: classId,
        subject_id: subjectId,
      },
      ...tx,
    });
    assigned = Boolean(assignment);
  }

  return { allowed: assigned, faculty, status: assigned ? 200 : 403 };
};

/** Verify access to a class before returning its roster or schedule. */
const assertClassAccess = async (user, classId, transaction = null) => {
  const tx = transaction ? { transaction } : {};
  if (!classId) return { allowed: false, status: 400 };
  if (isAdmin(user)) return { allowed: true, faculty: null, status: 200 };
  if (!isFacultyUser(user)) return { allowed: false, faculty: null, status: 403 };

  const faculty = await Faculty.findOne({ where: { user_id: user.uid }, ...tx });
  if (!faculty) return { allowed: false, faculty: null, status: 404 };

  const sectionId = sectionIdFromClass(classId);
  if (String(classId).startsWith("SEC_") && !sectionId) {
    return { allowed: false, faculty: null, status: 400 };
  }

  const assigned = sectionId
    ? await CourseSection.findOne({ where: { section_id: sectionId, faculty_id: faculty.faculty_id }, ...tx })
    : await Timetable.findOne({ where: { class_pk: classId, faculty_id: faculty.faculty_id }, ...tx });
  return { allowed: Boolean(assigned), faculty, status: assigned ? 200 : 403 };
};

/**
 * Admin updates need an instructor id even though Admin has no Faculty profile.
 * Prefer the existing record's instructor, then the unique section/timetable
 * assignment. Never invent a faculty id or silently pick one of several teachers.
 */
const resolveAttendanceFacultyId = async (classId, subjectId, transaction = null) => {
  const tx = transaction ? { transaction } : {};
  const existing = await Attendance.findAll({
    where: { class_id: String(classId), subject_id: subjectId },
    attributes: ["faculty_id"],
    ...tx,
  });
  const existingIds = [...new Set(existing.map((row) => row.faculty_id).filter(Boolean))];
  if (existingIds.length === 1) return existingIds[0];
  if (existingIds.length > 1) {
    const error = new Error("Attendance records have conflicting instructors");
    error.statusCode = 409;
    throw error;
  }

  const sectionId = sectionIdFromClass(classId);
  if (sectionId) {
    const section = await CourseSection.findOne({ where: { section_id: sectionId, subject_id: subjectId }, ...tx });
    if (section?.faculty_id) return section.faculty_id;
  } else {
    const assignments = await Timetable.findAll({
      where: { class_pk: classId, subject_id: subjectId },
      attributes: ["faculty_id"],
      ...tx,
    });
    const assignmentIds = [...new Set(assignments.map((row) => row.faculty_id).filter(Boolean))];
    if (assignmentIds.length === 1) return assignmentIds[0];
    if (assignmentIds.length > 1) {
      const error = new Error("Multiple instructors are assigned; an administrator must resolve the attendance record");
      error.statusCode = 409;
      throw error;
    }
  }

  const error = new Error("No assigned instructor could be resolved for this attendance record");
  error.statusCode = 400;
  throw error;
};

const getClassStudents = async (classId, transaction = null) => {
  const tx = transaction ? { transaction } : {};
  const sectionId = sectionIdFromClass(classId);
  if (sectionId) {
    const enrollments = await Enrollment.findAll({
      where: { section_id: sectionId, status: ["Enrolled", "Completed"] },
      include: [{ model: Student, required: true }],
      ...tx,
    });
    return enrollments.map((enrollment) => enrollment.Student).filter(Boolean);
  }
  return Student.findAll({
    where: { class_pk: classId },
    attributes: ["student_id", "name", "class_pk"],
    ...tx,
  });
};

const hasInvalidStudent = async (classId, entries, transaction = null) => {
  const students = await getClassStudents(classId, transaction);
  const validIds = new Set(students.map((student) => String(student.student_id)));
  const seenIds = new Set();
  return entries.some((entry) => {
    const studentId = String(entry.student_id);
    if (!validIds.has(studentId) || seenIds.has(studentId)) return true;
    seenIds.add(studentId);
    return false;
  });
};

/** Do not let one assigned instructor overwrite another instructor's records. */
const hasConflictingAttendanceOwner = async (classId, subjectId, facultyId, transaction = null) => {
  if (!facultyId) return false;
  const records = await Attendance.findAll({
    where: { class_id: String(classId), subject_id: subjectId },
    attributes: ["faculty_id"],
    ...(transaction ? { transaction } : {}),
  });
  return records.some(
    (record) => record.faculty_id && String(record.faculty_id) !== String(facultyId)
  );
};

export const markSectionAttendance = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { section_id, date, lecture_no = 1, attendance } = req.body;
    const section = await CourseSection.findByPk(section_id, { transaction: t });
    if (!section) {
      await t.rollback();
      return res.status(404).json({ success: false, message: "Course section not found" });
    }

    if (!isAdmin(req.user)) {
      const faculty = await Faculty.findOne({ where: { user_id: req.user.uid }, transaction: t });
      if (!faculty || faculty.faculty_id !== section.faculty_id) {
        await t.rollback();
        return res.status(403).json({ success: false, message: "Access denied: not assigned to this section" });
      }
    }

    if (await hasInvalidStudent(`SEC_${section.section_id}`, attendance, t)) {
      await t.rollback();
      return res.status(400).json({ success: false, message: "Attendance contains a student outside this section" });
    }

    const records = attendance.map(({ student_id, status }) => ({
      student_id,
      subject_id: section.subject_id,
      faculty_id: section.faculty_id,
      class_id: `SEC_${section.section_id}`,
      lecture_no,
      date,
      status,
    }));

    await Attendance.bulkCreate(records, { transaction: t });
    await t.commit();
    return res.status(201).json({ success: true, message: "Section attendance recorded", count: records.length });
  } catch (error) {
    await t.rollback();
    if (error.name === "SequelizeUniqueConstraintError") {
      return res.status(409).json({
        success: false,
        code: "DUPLICATE_ATTENDANCE",
        message: "Attendance already recorded for this section, date, and lecture",
      });
    }
    console.error("MarkSectionAttendance Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const markAttendance = async (req, res) => {
  // Validate BEFORE opening a transaction to prevent connection pool leaks
  if (!isFacultyUser(req.user) && !isAdmin(req.user)) {
    return res.status(403).json({ message: "Access denied: Faculty or Admin role required" });
  }

  const {
    subject_id,
    class_id,
    lecture_no,
    date,
    attendance // array
  } = req.body;

  if (
    !subject_id ||
    !class_id ||
    !lecture_no ||
    !date ||
    !Array.isArray(attendance) ||
    attendance.length === 0
  ) {
    return res.status(400).json({ message: "Invalid input data" });
  }

  const t = await sequelize.transaction();

  try {
    const access = await getAttendanceAccess(req.user, class_id, subject_id, t);
    if (!access.allowed) {
      await t.rollback();
      return res.status(access.status).json({
        success: false,
        message: access.status === 404 ? "Faculty record not found" : "Access denied: not assigned to this class and subject"
      });
    }

    const faculty_id = access.faculty?.faculty_id || await resolveAttendanceFacultyId(class_id, subject_id, t);

    if (await hasInvalidStudent(class_id, attendance, t)) {
      await t.rollback();
      return res.status(400).json({ success: false, message: "Attendance contains a student outside this class" });
    }

    const records = attendance.map(({ student_id, status }) => ({
      student_id,
      subject_id,
      class_id,
      faculty_id,
      lecture_no,
      date,
      status
    }));

    const result = await Attendance.bulkCreate(records, { transaction: t, validate: true });

    await t.commit();

    return res.status(201).json({
      message: "Attendance marked successfully",
      data: result
    });

  } catch (error) {
    await t.rollback();
    console.error("FULL ERROR:", error);


    //  Unique constraint safety
    if (error.name === "SequelizeUniqueConstraintError") {
      return res
        .status(409)
        .json({ message: "Duplicate attendance detected" });
    }

    console.error(error);
    return res.status(500).json({ message: error.message });
  }
};

export const getAttendance  = async (req, res) => {
  try {
    const { class_id, subject_id, lecture_no, date } = req.params;
    if (!class_id || !subject_id || !lecture_no || !date) {
      return res.status(400).json({ message: "Missing parameters" });
    }

    const access = await getAttendanceAccess(req.user, class_id, subject_id);
    if (!access.allowed) {
      return res.status(access.status).json({ message: "Access denied: not assigned to this class and subject" });
    }

    const students = await getClassStudents(class_id);
    const attendanceRecords = await Attendance.findAll({
      where: {
        class_id: String(class_id),
        subject_id,
        lecture_no,
        date,
      },
      attributes: ["student_id", "status"],
    });
    const statusByStudent = new Map(attendanceRecords.map((record) => [record.student_id, record.status]));

    const formatted = students.map((student) => ({
      student_id: student.student_id,
      name: student.name,
      status: statusByStudent.get(student.student_id) || "Absent",
    }));

    return res.status(200).json(formatted);

  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
};




export const updateAttendance = async (req, res) => {
  const {
    class_id,
    subject_id,
    lecture_no,
    date,
    students,
  } = req.body || {};

  if (!class_id || !subject_id || !lecture_no || !date) {
    return res.status(400).json({
      success: false,
      message: "Missing required fields",
    });
  }

  if (!Array.isArray(students) || students.length === 0) {
    return res.status(400).json({
      success: false,
      message: "Students array is required",
    });
  }

  const t = await sequelize.transaction();
  try {
    const access = await getAttendanceAccess(req.user, class_id, subject_id, t);
    if (!access.allowed) {
      await t.rollback();
      return res.status(access.status).json({
        success: false,
        message: access.status === 404 ? "Faculty not found" : "Access denied: not assigned to this class and subject",
      });
    }

    if (await hasInvalidStudent(class_id, students, t)) {
      await t.rollback();
      return res.status(400).json({ success: false, message: "Attendance contains a student outside this class" });
    }

    const faculty_id = access.faculty?.faculty_id || await resolveAttendanceFacultyId(class_id, subject_id, t);
    if (!isAdmin(req.user) && await hasConflictingAttendanceOwner(class_id, subject_id, faculty_id, t)) {
      await t.rollback();
      return res.status(403).json({ success: false, message: "Access denied: attendance belongs to another instructor" });
    }

    const attendanceData = students.map((student) => ({
      student_id: student.student_id,
      subject_id,
      faculty_id,
      class_id,
      lecture_no,
      date,
      status: student.status,
    }));

    await Attendance.bulkCreate(attendanceData, {
      updateOnDuplicate: ["status", "faculty_id", "updatedAt"],
      transaction: t,
    });
    await t.commit();

    return res.status(200).json({
      success: true,
      message: "Attendance updated successfully",
    });
  } catch (error) {
    await t.rollback();
    console.error("Update Attendance Error:", error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode ? error.message : "Server error",
    });
  }
};



export const deleteAttendance = async (req, res) => {
  try {
    const attendance_id = req.params.attendance_id || req.params.id;
    const attendanceRecord = await Attendance.findByPk(attendance_id);
    if (!attendanceRecord) {
      return res.status(404).json({ message: "Attendance record not found" });
    }

    const access = await getAttendanceAccess(
      req.user,
      attendanceRecord.class_id,
      attendanceRecord.subject_id
    );
    if (!access.allowed) {
      return res.status(access.status).json({
        success: false,
        message: access.status === 404 ? "Faculty not found" : "Access denied: not assigned to this attendance record",
      });
    }
    if (
      !isAdmin(req.user) &&
      attendanceRecord.faculty_id &&
      String(attendanceRecord.faculty_id) !== String(access.faculty?.faculty_id)
    ) {
      return res.status(403).json({ success: false, message: "Access denied: attendance belongs to another instructor" });
    }

    await attendanceRecord.destroy();
    return res.status(200).json({ message: "Attendance record deleted successfully" });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
};

export const getStudentByClass = async (req, res) => {
  try {
    const { class_id } = req.params;
    const access = await assertClassAccess(req.user, class_id);
    if (!access.allowed) {
      return res.status(access.status).json({ success: false, message: "Access denied: not assigned to this class" });
    }

    const students = await getClassStudents(class_id);

    return res.status(200).json({
      success: true,
      data: students
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  }
};

export const getSubjectsByFacultyAndClass = async (req, res) => {
  try {
    const { class_id, date } = req.params;
    const access = await assertClassAccess(req.user, class_id);
    if (!access.allowed) {
      return res.status(access.status).json({ success: false, message: "Access denied: not assigned to this class" });
    }

    const selectedDate = new Date(date);
    if (Number.isNaN(selectedDate.getTime())) {
      return res.status(400).json({ message: "Invalid date" });
    }
    const dayName = selectedDate.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
    const timetableWhere = { class_pk: class_id, day_of_week: dayName };
    if (!isAdmin(req.user)) timetableWhere.faculty_id = access.faculty.faculty_id;

    const subjects = await Subject.findAll({
      attributes: ["subject_id", "subject_name"],
      include: [
        {
          model: Timetable,
          where: timetableWhere,
          attributes: [],
          required: true,
        },
      ],
      group: ["Subject.subject_id"],
    });

    return res.json({
      success: true,
      data: subjects,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};




export const getClasses = async (req, res) => {
  try {
    let course_id = req.user.course_id;
    if (!course_id && !isAdmin(req.user)) {
      const faculty = await Faculty.findOne({ where: { user_id: req.user.uid }, attributes: ["course_id"] });
      course_id = faculty?.course_id || null;
    }
    if (!course_id && !isAdmin(req.user)) {
      return res.status(403).json({ success: false, message: "No course is assigned to this faculty account" });
    }
    const classes = await Class.findAll({
      ...(course_id ? { where: { course_id } } : {}),
      attributes: ["id", "class_id", "course_id", "year", "section", "academic_year", "semester"]
    });
    return res.json({ success: true, data: classes });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const getLecturesBySubjectAndDate = async (req, res) => {
  try {
    const { class_id, subject_id, date } = req.params;
    const access = await getAttendanceAccess(req.user, class_id, subject_id);
    if (!access.allowed) {
      return res.status(access.status).json({ success: false, message: "Access denied: not assigned to this class and subject" });
    }

    const selectedDate = new Date(date);
    if (Number.isNaN(selectedDate.getTime())) {
      return res.status(400).json({ message: "Invalid date" });
    }
    const dayName = selectedDate.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
    const where = { class_pk: class_id, subject_id, day_of_week: dayName };
    if (!isAdmin(req.user)) where.faculty_id = access.faculty.faculty_id;

    const lectureCount = await Timetable.count({ where });

    return res.json({
      success: true,
      count: lectureCount,
    });

  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
//student fetch the own attendacne 


export const getStudentAttendance = async (req, res) => {
  try {
    const uid = req.user.uid;

    // ✅ Get student using logged-in user
    const student = await Student.findOne({
      where: { user_id: uid }
    });

    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }

    // ✅ Subject-wise grouped attendance
    const subjectAttendance = await Attendance.findAll({
      where: { student_id: student.student_id },
      attributes: [
        "subject_id",
        [Sequelize.fn("COUNT", Sequelize.col("Attendance.id")), "total_classes"],
        [
          Sequelize.fn(
            "SUM",
            Sequelize.literal(`CASE WHEN status = 'Present' THEN 1 ELSE 0 END`)
          ),
          "present"
        ]
      ],
      include: [
        {
          model: Subject,
          attributes: ["subject_name"]
        }
      ],
      group: ["Attendance.subject_id", "Subject.subject_id"]
    });

    let overallTotal = 0;
    let overallPresent = 0;

    const formattedSubjects = subjectAttendance.map(item => {
      const totalClasses = parseInt(item.get("total_classes"));
      const present = parseInt(item.get("present"));
      const absent = totalClasses - present;

      overallTotal += totalClasses;
      overallPresent += present;

      return {
        subject_name: item.Subject.subject_name,
        total_classes: totalClasses,
        present: present,
        absent: absent
      };
    });

    // ✅ Final Response (MATCHES YOUR FRONTEND)
    res.status(200).json({
      students: {
        student_id: student.student_id,
        total_classes: overallTotal,
        present: overallPresent,
        subject_wise: formattedSubjects
      }
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server Error" });
  }
};
