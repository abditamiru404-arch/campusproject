import { Op } from "sequelize";
import { sequelize } from "../config/db.js";
import {
  College,
  CourseSection,
  Department,
  Enrollment,
  Faculty,
  Semester,
  Student,
  Subject,
  SubjectPrerequisite,
  Attendance,
  SubjectResult,
} from "../model/index.js";

const getDepartmentSubjectIds = async (departmentId, transaction = null) => {
  const subjects = await Subject.findAll({
    where: { course_id: departmentId },
    attributes: ["subject_id"],
    transaction,
  });
  return subjects.map((s) => s.subject_id);
};

export const getDepartmentOverview = async (req, res) => {
  try {
    const deptId = req.resolvedDepartmentId;
    const [department, activeSemester, subjects, facultyList, studentsCount] = await Promise.all([
      Department.findOne({
        where: { department_id: deptId },
        attributes: ["department_id", "department_code", "department_name", "college_id", "head_faculty_id"],
        include: [
          { model: College, attributes: ["college_id", "college_name"], required: false },
          { model: Faculty, as: "DepartmentHead", attributes: ["faculty_id", "name", "email"], required: false },
        ],
      }),
      Semester.findOne({
        where: { is_active: true },
        attributes: ["semester_id", "academic_year", "term", "start_date", "end_date", "add_drop_deadline"],
      }),
      Subject.findAll({
        where: { course_id: deptId },
        attributes: ["subject_id", "subject_name", "credit", "semester", "description"],
        order: [["subject_id", "ASC"]],
      }),
      Faculty.findAll({
        where: { course_id: deptId },
        attributes: ["faculty_id", "name", "email", "phone"],
        order: [["name", "ASC"]],
      }),
      Student.count({
        where: { [Op.or]: [{ department_id: deptId }, { course_id: deptId }] },
      }),
    ]);

    if (!department) {
      return res.status(404).json({ success: false, message: "Assigned department not found" });
    }

    const subjectIds = subjects.map((s) => s.subject_id);
    const sections = subjectIds.length
      ? await CourseSection.findAll({
          where: { subject_id: { [Op.in]: subjectIds } },
          include: [
            { model: Subject, attributes: ["subject_id", "subject_name", "credit"] },
            { model: Semester, attributes: ["semester_id", "academic_year", "term", "is_active"] },
            { model: Faculty, attributes: ["faculty_id", "name", "email"] },
          ],
          order: [["section_id", "ASC"]],
        })
      : [];

    const totalCapacity = sections.reduce((sum, sec) => sum + Number(sec.capacity || 0), 0);
    const totalEnrolled = sections.reduce((sum, sec) => sum + Number(sec.enrolled_count || 0), 0);

    return res.json({
      success: true,
      department,
      active_semester: activeSemester,
      summary: {
        courses_count: subjects.length,
        sections_count: sections.length,
        faculty_count: facultyList.length,
        students_count: studentsCount,
        total_capacity: totalCapacity,
        total_enrolled: totalEnrolled,
        utilization_pct: totalCapacity > 0 ? Math.round((totalEnrolled / totalCapacity) * 100) : 0,
      },
      subjects,
      sections,
      faculty: facultyList,
    });
  } catch (error) {
    console.error("GetDepartmentOverview Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const getDepartmentCourses = async (req, res) => {
  try {
    const deptId = req.resolvedDepartmentId;
    const subjects = await Subject.findAll({
      where: { course_id: deptId },
      attributes: ["id", "subject_id", "subject_name", "credit", "semester", "lecture_per_week", "description"],
      order: [["semester", "ASC"], ["subject_id", "ASC"]],
    });

    const subjectIds = subjects.map((s) => s.subject_id);
    const prereqs = subjectIds.length
      ? await SubjectPrerequisite.findAll({
          where: { subject_id: { [Op.in]: subjectIds } },
          attributes: ["subject_id", "prerequisite_subject_id"],
        })
      : [];

    const prereqMap = new Map();
    for (const p of prereqs) {
      if (!prereqMap.has(p.subject_id)) prereqMap.set(p.subject_id, []);
      prereqMap.get(p.subject_id).push(p.prerequisite_subject_id);
    }

    const enriched = subjects.map((s) => ({
      ...s.toJSON(),
      prerequisites: prereqMap.get(s.subject_id) || [],
    }));

    return res.json({ success: true, data: enriched });
  } catch (error) {
    console.error("GetDepartmentCourses Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const createDepartmentCourse = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const deptId = req.resolvedDepartmentId;
    const { subject_id, subject_name, credit, semester = 1, description = "", prerequisite_subject_id } = req.body;

    const existing = await Subject.findOne({ where: { subject_id }, transaction: t });
    if (existing) {
      await t.rollback();
      return res.status(409).json({ success: false, message: `Course code ${subject_id} already exists` });
    }

    const created = await Subject.create(
      {
        subject_id: subject_id.trim().toUpperCase(),
        course_id: deptId,
        subject_name: subject_name.trim(),
        credit,
        semester,
        description: description || null,
      },
      { transaction: t }
    );

    if (prerequisite_subject_id) {
      await SubjectPrerequisite.create(
        {
          subject_id: created.subject_id,
          prerequisite_subject_id: prerequisite_subject_id.trim().toUpperCase(),
        },
        { transaction: t }
      );
    }

    await t.commit();
    return res.status(201).json({ success: true, data: created });
  } catch (error) {
    await t.rollback();
    console.error("CreateDepartmentCourse Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const updateDepartmentCourse = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const deptId = req.resolvedDepartmentId;
    const { subjectId } = req.params;
    const subject = await Subject.findOne({ where: { subject_id: subjectId }, transaction: t });

    if (!subject) {
      await t.rollback();
      return res.status(404).json({ success: false, message: "Course not found" });
    }
    if (subject.course_id !== deptId) {
      await t.rollback();
      return res.status(403).json({
        success: false,
        code: "FORBIDDEN_DEPARTMENT_SCOPE",
        message: "Access denied: course belongs to another department",
      });
    }

    const { subject_name, credit, semester, description, prerequisite_subject_id } = req.body;
    await subject.update(
      {
        ...(subject_name !== undefined ? { subject_name: subject_name.trim() } : {}),
        ...(credit !== undefined ? { credit } : {}),
        ...(semester !== undefined ? { semester } : {}),
        ...(description !== undefined ? { description } : {}),
      },
      { transaction: t }
    );

    if (prerequisite_subject_id !== undefined) {
      await SubjectPrerequisite.destroy({ where: { subject_id: subject.subject_id }, transaction: t });
      if (prerequisite_subject_id && prerequisite_subject_id !== subject.subject_id) {
        await SubjectPrerequisite.create(
          {
            subject_id: subject.subject_id,
            prerequisite_subject_id: prerequisite_subject_id.trim().toUpperCase(),
          },
          { transaction: t }
        );
      }
    }

    await t.commit();
    return res.json({ success: true, data: subject });
  } catch (error) {
    await t.rollback();
    console.error("UpdateDepartmentCourse Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const getDepartmentSections = async (req, res) => {
  try {
    const deptId = req.resolvedDepartmentId;
    const subjectIds = await getDepartmentSubjectIds(deptId);
    if (!subjectIds.length) {
      return res.json({ success: true, data: [] });
    }

    const sections = await CourseSection.findAll({
      where: { subject_id: { [Op.in]: subjectIds } },
      include: [
        { model: Subject, attributes: ["subject_id", "subject_name", "credit"] },
        { model: Semester, attributes: ["semester_id", "academic_year", "term", "is_active"] },
        { model: Faculty, attributes: ["faculty_id", "name", "email"] },
      ],
      order: [["semester_id", "DESC"], ["section_id", "ASC"]],
    });

    return res.json({ success: true, data: sections });
  } catch (error) {
    console.error("GetDepartmentSections Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const createDepartmentSection = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const deptId = req.resolvedDepartmentId;
    const { section_code, subject_id, semester_id, faculty_id, room, schedule_summary, capacity = 50 } = req.body;

    const [subject, faculty, semester] = await Promise.all([
      Subject.findOne({ where: { subject_id }, transaction: t }),
      Faculty.findOne({ where: { faculty_id }, transaction: t }),
      Semester.findByPk(semester_id, { transaction: t }),
    ]);

    if (!subject) {
      await t.rollback();
      return res.status(404).json({ success: false, message: "Course not found" });
    }
    if (subject.course_id !== deptId) {
      await t.rollback();
      return res.status(403).json({
        success: false,
        code: "FORBIDDEN_DEPARTMENT_SCOPE",
        message: "Access denied: course belongs to another department",
      });
    }
    if (!faculty || faculty.course_id !== deptId) {
      await t.rollback();
      return res.status(403).json({
        success: false,
        code: "FORBIDDEN_DEPARTMENT_SCOPE",
        message: "Assigned instructor must belong to your department",
      });
    }
    if (!semester) {
      await t.rollback();
      return res.status(404).json({ success: false, message: "Academic semester not found" });
    }

    // Basic room/schedule conflict check within the same term
    if (room && schedule_summary) {
      const conflict = await CourseSection.findOne({
        where: { semester_id, room: room.trim(), schedule_summary: schedule_summary.trim() },
        transaction: t,
      });
      if (conflict) {
        await t.rollback();
        return res.status(409).json({
          success: false,
          code: "SCHEDULE_CONFLICT",
          message: `Room ${room} is already booked for "${schedule_summary}" in this term`,
        });
      }
    }

    const section = await CourseSection.create(
      {
        section_code: section_code.trim().toUpperCase(),
        subject_id: subject.subject_id,
        semester_id,
        faculty_id: faculty.faculty_id,
        room: room?.trim() || null,
        schedule_summary: schedule_summary?.trim() || null,
        capacity,
        enrolled_count: 0,
      },
      { transaction: t }
    );

    await t.commit();
    return res.status(201).json({ success: true, data: section });
  } catch (error) {
    await t.rollback();
    if (error.name === "SequelizeUniqueConstraintError") {
      return res.status(409).json({
        success: false,
        message: "Section code already exists for this course and semester",
      });
    }
    console.error("CreateDepartmentSection Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const updateDepartmentSection = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const deptId = req.resolvedDepartmentId;
    const { sectionId } = req.params;
    const section = await CourseSection.findByPk(sectionId, {
      include: [{ model: Subject, attributes: ["subject_id", "course_id"] }],
      transaction: t,
    });

    if (!section) {
      await t.rollback();
      return res.status(404).json({ success: false, message: "Section not found" });
    }
    if (section.Subject?.course_id !== deptId) {
      await t.rollback();
      return res.status(403).json({
        success: false,
        code: "FORBIDDEN_DEPARTMENT_SCOPE",
        message: "Access denied: section belongs to another department",
      });
    }

    const { faculty_id, room, schedule_summary, capacity, section_code } = req.body;

    if (faculty_id) {
      const faculty = await Faculty.findOne({ where: { faculty_id }, transaction: t });
      if (!faculty || faculty.course_id !== deptId) {
        await t.rollback();
        return res.status(403).json({
          success: false,
          code: "FORBIDDEN_DEPARTMENT_SCOPE",
          message: "Instructor must belong to your department",
        });
      }
    }

    if (capacity !== undefined && Number(capacity) < Number(section.enrolled_count)) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        message: `Capacity (${capacity}) cannot be lower than current enrolled count (${section.enrolled_count})`,
      });
    }

    await section.update(
      {
        ...(section_code !== undefined ? { section_code: section_code.trim().toUpperCase() } : {}),
        ...(faculty_id !== undefined ? { faculty_id } : {}),
        ...(room !== undefined ? { room: room?.trim() || null } : {}),
        ...(schedule_summary !== undefined ? { schedule_summary: schedule_summary?.trim() || null } : {}),
        ...(capacity !== undefined ? { capacity } : {}),
      },
      { transaction: t }
    );

    await t.commit();
    return res.json({ success: true, data: section });
  } catch (error) {
    await t.rollback();
    console.error("UpdateDepartmentSection Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const deleteDepartmentSection = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const deptId = req.resolvedDepartmentId;
    const { sectionId } = req.params;
    const section = await CourseSection.findByPk(sectionId, {
      include: [{ model: Subject, attributes: ["subject_id", "course_id"] }],
      transaction: t,
    });

    if (!section) {
      await t.rollback();
      return res.status(404).json({ success: false, message: "Section not found" });
    }
    if (section.Subject?.course_id !== deptId) {
      await t.rollback();
      return res.status(403).json({
        success: false,
        code: "FORBIDDEN_DEPARTMENT_SCOPE",
        message: "Access denied: section belongs to another department",
      });
    }

    const activeEnrollments = await Enrollment.count({
      where: { section_id: section.section_id, status: { [Op.in]: ["Pending", "Enrolled", "Completed"] } },
      transaction: t,
    });

    if (activeEnrollments > 0 || section.enrolled_count > 0) {
      await t.rollback();
      return res.status(409).json({
        success: false,
        code: "SECTION_HAS_ENROLLMENTS",
        message: "Cannot delete a section that has active student enrollments",
      });
    }

    await section.destroy({ transaction: t });
    await t.commit();
    return res.json({ success: true, message: "Section deleted successfully" });
  } catch (error) {
    await t.rollback();
    console.error("DeleteDepartmentSection Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const getDepartmentDirectory = async (req, res) => {
  try {
    const deptId = req.resolvedDepartmentId;
    const [faculty, students] = await Promise.all([
      Faculty.findAll({
        where: { course_id: deptId },
        attributes: ["faculty_id", "name", "email", "phone"],
        order: [["name", "ASC"]],
      }),
      Student.findAll({
        where: { [Op.or]: [{ department_id: deptId }, { course_id: deptId }] },
        attributes: ["student_id", "name", "email", "year_of_study", "academic_status", "current_semester"],
        order: [["student_id", "ASC"]],
      }),
    ]);

    return res.json({ success: true, faculty, students });
  } catch (error) {
    console.error("GetDepartmentDirectory Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const getDepartmentAcademicProgress = async (req, res) => {
  try {
    const deptId = req.resolvedDepartmentId;
    const subjectIds = await getDepartmentSubjectIds(deptId);
    if (!subjectIds.length) {
      return res.json({ success: true, courses: [], attendance_summary: { total: 0, present_pct: 0 } });
    }

    const [attendanceRows, results] = await Promise.all([
      Attendance.findAll({
        where: { subject_id: { [Op.in]: subjectIds } },
        attributes: ["subject_id", "status"],
      }),
      SubjectResult.findAll({
        where: { subject_id: { [Op.in]: subjectIds } },
        attributes: ["subject_id", "grade", "percentage"],
      }),
    ]);

    const presentCount = attendanceRows.filter((a) => a.status === "Present" || a.status === "Late").length;
    const attendancePct = attendanceRows.length > 0 ? Math.round((presentCount / attendanceRows.length) * 100) : 0;

    const gradeCounts = {};
    for (const r of results) {
      const g = r.grade || "Pending";
      gradeCounts[g] = (gradeCounts[g] || 0) + 1;
    }

    return res.json({
      success: true,
      attendance_summary: {
        total_records: attendanceRows.length,
        present_pct: attendancePct,
      },
      grade_distribution: gradeCounts,
    });
  } catch (error) {
    console.error("GetDepartmentAcademicProgress Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};
