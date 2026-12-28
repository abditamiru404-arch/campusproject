import { CourseSection, Semester, Subject, Faculty, Enrollment, Student, AuditLog } from "../model/index.js";
import { isFacultyUser } from "../middleware/scopeMiddleware.js";

const logSectionAudit = async (actorUserId, actorRole, action, targetId, details) => {
  try {
    await AuditLog.create({
      actor_user_id: actorUserId,
      actor_role: actorRole,
      action,
      target_entity: "CourseSection",
      target_id: String(targetId),
      details: details ? JSON.stringify(details) : null,
    });
  } catch (err) {
    console.error("Section audit log write failed:", err);
  }
};

export const getSections = async (req, res) => {
  try {
    const where = {};
    if (req.query.semester_id) where.semester_id = req.query.semester_id;
    if (req.query.subject_id) where.subject_id = req.query.subject_id;
    if (req.query.faculty_id) where.faculty_id = req.query.faculty_id;
    if (isFacultyUser(req.user)) {
      const faculty = await Faculty.findOne({ where: { user_id: req.user.uid }, attributes: ["faculty_id"] });
      if (!faculty) {
        return res.json({ success: true, data: [] });
      }
      where.faculty_id = faculty.faculty_id;
    }

    const page = req.query.page ? Math.max(1, parseInt(req.query.page, 10) || 1) : null;
    const limit = req.query.limit ? Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20)) : 20;

    const queryOptions = {
      where,
      include: [
        { model: Subject, attributes: ["subject_id", "subject_name", "credit", "description"] },
        { model: Semester, attributes: ["semester_id", "academic_year", "term", "is_active", "add_drop_deadline"] },
        { model: Faculty, attributes: ["faculty_id", "name", "email"] },
      ],
      order: [["section_id", "ASC"]],
    };

    if (page) {
      queryOptions.limit = limit;
      queryOptions.offset = (page - 1) * limit;
      const { count, rows } = await CourseSection.findAndCountAll(queryOptions);
      return res.json({
        success: true,
        data: rows,
        pagination: { total: count, page, limit, totalPages: Math.ceil(count / limit) },
      });
    }

    const sections = await CourseSection.findAll(queryOptions);
    return res.json({ success: true, data: sections });
  } catch (error) {
    console.error("GetSections Error:", error);
    return res.status(500).json({ success: false, code: "INTERNAL_ERROR", message: "Internal server error" });
  }
};

export const createSection = async (req, res) => {
  try {
    const { section_code, subject_id, semester_id, faculty_id, room, schedule_summary, capacity = 50 } = req.body;

    if (!section_code || !subject_id || !semester_id || !faculty_id) {
      return res.status(400).json({ success: false, code: "MISSING_REQUIRED_FIELDS", message: "section_code, subject_id, semester_id, and faculty_id are required" });
    }

    const section = await CourseSection.create({
      section_code,
      subject_id,
      semester_id,
      faculty_id,
      room: room || null,
      schedule_summary: schedule_summary || null,
      capacity,
      enrolled_count: 0,
    });

    return res.status(201).json({ success: true, data: section });
  } catch (error) {
    if (error.name === "SequelizeUniqueConstraintError") {
      return res.status(409).json({ success: false, code: "SECTION_EXISTS", message: "Section already exists for this subject and semester" });
    }
    if (error.name === "SequelizeForeignKeyConstraintError") {
      return res.status(400).json({ success: false, code: "INVALID_REFERENCE", message: "Invalid subject_id, semester_id, or faculty_id" });
    }
    console.error("CreateSection Error:", error);
    return res.status(500).json({ success: false, code: "INTERNAL_ERROR", message: "Internal server error" });
  }
};

export const getSectionRoster = async (req, res) => {
  try {
    const { id } = req.params;
    const section = await CourseSection.findByPk(id, {
      include: [
        { model: Subject, attributes: ["subject_id", "subject_name", "credit"] },
        { model: Semester, attributes: ["academic_year", "term"] },
      ],
    });

    if (!section) {
      return res.status(404).json({ success: false, code: "SECTION_NOT_FOUND", message: "Section not found" });
    }

    // Object-level RBAC: Faculty can only view rosters of their own assigned sections
    if (isFacultyUser(req.user)) {
      const faculty = await Faculty.findOne({ where: { user_id: req.user.uid }, attributes: ["faculty_id"] });
      if (!faculty || faculty.faculty_id !== section.faculty_id) {
        return res.status(403).json({ success: false, code: "ACCESS_DENIED", message: "Access denied: not assigned to this section" });
      }
    }

    const enrollments = await Enrollment.findAll({
      where: { section_id: id, status: ["Enrolled", "Completed"] },
      include: [{ model: Student, attributes: ["student_id", "name", "email", "academic_status"] }],
      order: [["enrolled_at", "ASC"]],
    });

    return res.json({ success: true, section, roster: enrollments });
  } catch (error) {
    console.error("GetSectionRoster Error:", error);
    return res.status(500).json({ success: false, code: "INTERNAL_ERROR", message: "Internal server error" });
  }
};

export const updateSection = async (req, res) => {
  try {
    const { id } = req.params;
    const { section_code, subject_id, semester_id, faculty_id, room, schedule_summary, capacity } = req.body;

    const section = await CourseSection.findByPk(id);
    if (!section) {
      return res.status(404).json({ success: false, code: "SECTION_NOT_FOUND", message: "Section not found" });
    }

    // Capacity cannot be reduced below current enrollment
    if (capacity !== undefined && capacity < section.enrolled_count) {
      return res.status(400).json({
        success: false,
        code: "CAPACITY_BELOW_ENROLLMENT",
        message: `Cannot reduce capacity to ${capacity}: ${section.enrolled_count} student(s) already enrolled`,
      });
    }

    const updateData = {};
    if (section_code !== undefined) updateData.section_code = section_code;
    if (subject_id !== undefined) updateData.subject_id = subject_id;
    if (semester_id !== undefined) updateData.semester_id = semester_id;
    if (faculty_id !== undefined) updateData.faculty_id = faculty_id;
    if (room !== undefined) updateData.room = room || null;
    if (schedule_summary !== undefined) updateData.schedule_summary = schedule_summary || null;
    if (capacity !== undefined) updateData.capacity = capacity;

    await section.update(updateData);

    await logSectionAudit(
      req.user?.uid,
      req.user?.role,
      "UPDATE_SECTION",
      id,
      { updated: updateData }
    );

    return res.json({ success: true, message: "Section updated successfully", data: section });
  } catch (error) {
    if (error.name === "SequelizeUniqueConstraintError") {
      return res.status(409).json({ success: false, code: "SECTION_EXISTS", message: "Section code already exists for this subject and semester" });
    }
    console.error("UpdateSection Error:", error);
    return res.status(500).json({ success: false, code: "INTERNAL_ERROR", message: "Internal server error" });
  }
};

export const cancelSection = async (req, res) => {
  try {
    const { id } = req.params;

    const section = await CourseSection.findByPk(id);
    if (!section) {
      return res.status(404).json({ success: false, code: "SECTION_NOT_FOUND", message: "Section not found" });
    }

    // Check for active enrollments
    const activeEnrollments = await Enrollment.count({
      where: { section_id: id, status: ["Enrolled", "Completed"] },
    });

    if (activeEnrollments > 0) {
      return res.status(400).json({
        success: false,
        code: "HAS_ACTIVE_ENROLLMENTS",
        message: `Cannot cancel section: ${activeEnrollments} student(s) are actively enrolled. Drop enrollments first or deactivate instead.`,
      });
    }

    // Soft-deactivate (preserve historical records)
    await section.update({ is_active: false });

    await logSectionAudit(
      req.user?.uid,
      req.user?.role,
      "CANCEL_SECTION",
      id,
      { section_code: section.section_code, subject_id: section.subject_id, semester_id: section.semester_id }
    );

    return res.json({ success: true, message: "Section cancelled successfully", data: section });
  } catch (error) {
    console.error("CancelSection Error:", error);
    return res.status(500).json({ success: false, code: "INTERNAL_ERROR", message: "Internal server error" });
  }
};
