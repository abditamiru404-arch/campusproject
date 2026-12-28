import { Subject, SubjectPrerequisite, CourseSection, Enrollment, AuditLog } from "../model/index.js";
import { sequelize } from "../config/db.js";

const logSubjectAudit = async (actorUserId, actorRole, action, targetId, details) => {
  try {
    await AuditLog.create({
      actor_user_id: actorUserId,
      actor_role: actorRole,
      action,
      target_entity: "Subject",
      target_id: String(targetId),
      details: details ? JSON.stringify(details) : null,
    });
  } catch (err) {
    console.error("Subject audit log write failed:", err);
  }
};

export const createSubject = async (req, res) => {
  const t = await sequelize.transaction();
  const course_id = req.user.course_id; // Assuming course_id is available in req.
  // user

  try {
    const { subject_name, credit, semester, lecture_per_week } =
      req.body;
    const course = course_id.replace(/\d/g, "");

    const count = await Subject.count({
      where: { course_id },
    });

    const subject_id = `SUB${course}${String(count + 1).padStart(3, "0")}`;

    // Validation to require fields
    if (
      !subject_name ||
      !course_id ||
      !credit ||
      
      !semester ||
      !lecture_per_week
    ) {
      await t.rollback();
      return res.status(400).json({ success: false, code: "MISSING_REQUIRED_FIELDS", message: "All fields are required" });
    }
    // Validation to check if subject_id already exists
    const existingSubject = await Subject.findOne({ where: { subject_id } });
    if (existingSubject) {
      await t.rollback();
      return res.status(400).json({ success: false, code: "SUBJECT_ID_EXISTS", message: "Subject ID already exists" });
    }

    // Create new subject
    const newSubject = await Subject.create(
      {
        subject_id,
       
        course_id,
        subject_name,
        credit,
        semester,
        lecture_per_week,
      },
      { transaction: t },
    );
    await t.commit();
    await logSubjectAudit(req.user?.uid, req.user?.role, "CREATE_SUBJECT", subject_id, { subject_name, credit, semester, lecture_per_week });
    res
      .status(201)
      .json({ success: true, message: "Subject created successfully", data: newSubject });
  } catch (error) {
    await t.rollback();
    console.error("Error creating subject:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};

export const getAllSubjects = async (req, res) => {
  try {
    const course_id = req.user.course_id;
    const subjects = await Subject.findAll({where:{course_id}});
    if(!subjects)
      return res.status(404).json({ success: false, code: "NO_SUBJECTS_FOUND", message: "no subjects found" });
    res.status(200).json({ success: true, data: subjects });
  } catch (error) {
    console.error("Error fetching subjects:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};

export const getSubjectById = async (req, res) => {
  try {
    const { subject_id } = req.params;
    const subject = await Subject.findOne({ where: { subject_id } });
    if (!subject) {
      return res.status(404).json({ success: false, code: "SUBJECT_NOT_FOUND", message: "Subject not found" });
    }
    res.status(200).json({ success: true, data: subject });
  } catch (error) {
    console.error("Error fetching subject:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};

export const updateSubjectById = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { subject_id } = req.params;
    const { subject_name, credit, semester, lecture_per_week } = req.body;
    const course_id = req.user.course_id;

    const subject = await Subject.findOne({ where: { subject_id, course_id } });
    if (!subject) {
      await t.rollback();
      return res.status(404).json({ success: false, code: "SUBJECT_NOT_FOUND", message: "Subject not found in your course" });
    }
    await subject.update(
      {
        subject_name: subject_name || subject.subject_name,
        credit: credit !== undefined ? credit : subject.credit,
        semester: semester !== undefined ? semester : subject.semester,
        lecture_per_week: lecture_per_week !== undefined ? lecture_per_week : subject.lecture_per_week,
      },
      { transaction: t },
    );
    await t.commit();
    await logSubjectAudit(req.user?.uid, req.user?.role, "UPDATE_SUBJECT", subject_id, { subject_name, credit, semester, lecture_per_week });
    return res.status(200).json({ success: true, message: "Subject updated successfully", data: subject });
  } catch (error) {
    await t.rollback();
    console.error("Error updating subject:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};
export const deleteSubjectById = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { subject_id } = req.params;
    const course_id = req.user.course_id;
    const subject = await Subject.findOne({ where: { subject_id, course_id } });
    if (!subject) {
      await t.rollback();
      return res.status(404).json({ success: false, code: "SUBJECT_NOT_FOUND", message: "Subject not found in your course" });
    }

    // Check for dependent sections
    const dependentSections = await CourseSection.count({ where: { subject_id }, transaction: t });
    if (dependentSections > 0) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        code: "HAS_DEPENDENTS",
        message: `Cannot delete subject: ${dependentSections} section(s) reference it. Cancel sections first.`,
      });
    }

    // Check for dependent enrollments
    const dependentEnrollments = await Enrollment.count({
      include: [{ model: CourseSection, where: { subject_id } }],
      transaction: t,
    });
    if (dependentEnrollments > 0) {
      await t.rollback();
      return res.status(400).json({
        success: false,
        code: "HAS_ENROLLMENTS",
        message: "Cannot delete subject: student enrollments exist for this subject.",
      });
    }

    await subject.destroy({ transaction: t });

    await logSubjectAudit(
      req.user?.uid,
      req.user?.role,
      "DELETE_SUBJECT",
      subject_id,
      { subject_name: subject.subject_name }
    );

    await t.commit();
    return res.status(200).json({ success: true, message: "Subject deleted successfully" });
  } catch (error) {
    await t.rollback();
    console.error("Error deleting subject:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};

export const getSubjectPrerequisites = async (req, res) => {
  try {
    const { subject_id } = req.params;
    const prereqs = await SubjectPrerequisite.findAll({
      where: { subject_id },
      include: [
        {
          model: Subject,
          as: "PrerequisiteSubject",
          attributes: ["subject_id", "subject_name", "credit"],
        },
      ],
    });
    return res.json({ success: true, data: prereqs });
  } catch (error) {
    console.error("Error fetching prerequisites:", error);
    return res.status(500).json({ success: false, code: "INTERNAL_ERROR", message: "Internal server error" });
  }
};

export const addSubjectPrerequisite = async (req, res) => {
  try {
    const { subject_id } = req.params;
    const { prerequisite_subject_id } = req.body;

    if (!prerequisite_subject_id) {
      return res.status(400).json({ success: false, code: "MISSING_REQUIRED_FIELD", message: "prerequisite_subject_id is required" });
    }
    if (subject_id === prerequisite_subject_id) {
      return res.status(400).json({ success: false, code: "SELF_PREREQUISITE", message: "A subject cannot be a prerequisite of itself" });
    }

    // Circular prerequisite detection: check if prerequisite_subject_id already leads to subject_id
    const visited = new Set();
    const queue = [prerequisite_subject_id];
    while (queue.length > 0) {
      const current = queue.shift();
      if (current === subject_id) {
        return res.status(400).json({ success: false, code: "CIRCULAR_PREREQUISITE", message: "Circular prerequisite detected" });
      }
      if (visited.has(current)) continue;
      visited.add(current);
      const existingPrereqs = await SubjectPrerequisite.findAll({ where: { subject_id: current }, attributes: ["prerequisite_subject_id"] });
      for (const p of existingPrereqs) {
        queue.push(p.prerequisite_subject_id);
      }
    }

    const prereq = await SubjectPrerequisite.create({ subject_id, prerequisite_subject_id });
    return res.status(201).json({ success: true, data: prereq });
  } catch (error) {
    if (error.name === "SequelizeUniqueConstraintError") {
      return res.status(409).json({ success: false, code: "PREREQUISITE_ALREADY_ASSIGNED", message: "Prerequisite already assigned" });
    }
    if (error.name === "SequelizeForeignKeyConstraintError") {
      return res.status(404).json({ success: false, code: "SUBJECT_NOT_FOUND", message: "Subject or prerequisite subject not found" });
    }
    console.error("Error adding prerequisite:", error);
    return res.status(500).json({ success: false, code: "INTERNAL_ERROR", message: "Internal server error" });
  }
};

export const removeSubjectPrerequisite = async (req, res) => {
  try {
    const { subject_id, prereq_id } = req.params;
    const deleted = await SubjectPrerequisite.destroy({
      where: { subject_id, prerequisite_subject_id: prereq_id },
    });
    if (!deleted) {
      return res.status(404).json({ success: false, code: "PREREQUISITE_LINK_NOT_FOUND", message: "Prerequisite link not found" });
    }
    return res.json({ success: true, message: "Prerequisite removed" });
  } catch (error) {
    console.error("Error removing prerequisite:", error);
    return res.status(500).json({ success: false, code: "INTERNAL_ERROR", message: "Internal server error" });
  }
};
