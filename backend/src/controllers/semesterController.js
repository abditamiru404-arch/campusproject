import { sequelize } from "../config/db.js";
import { Semester, AuditLog } from "../model/index.js";
import { isCollegeRegistrar, isCentralRegistrar } from "../middleware/scopeMiddleware.js";

const logSemesterAudit = async (actorUserId, actorRole, action, targetId, details) => {
  try {
    await AuditLog.create({
      actor_user_id: actorUserId,
      actor_role: actorRole,
      action,
      target_entity: "Semester",
      target_id: String(targetId),
      details: details ? JSON.stringify(details) : null,
    });
  } catch (err) {
    console.error("Semester audit log write failed:", err);
  }
};

export const getSemesters = async (req, res) => {
  try {
    const semesters = await Semester.findAll({
      order: [["start_date", "DESC"]],
    });
    return res.json({ success: true, data: semesters });
  } catch (error) {
    console.error("GetSemesters Error:", error);
    return res.status(500).json({ success: false, code: "INTERNAL_ERROR", message: "Internal server error" });
  }
};

export const createSemester = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { academic_year, term, start_date, end_date, add_drop_deadline, is_active = false } = req.body;

    if (!academic_year || !term || !start_date || !end_date || !add_drop_deadline) {
      await t.rollback();
      return res.status(400).json({ success: false, code: "MISSING_SEMESTER_FIELDS", message: "All semester fields are required" });
    }

    if (end_date <= start_date) {
      await t.rollback();
      return res.status(400).json({ success: false, code: "INVALID_DATE_RANGE", message: "end_date must be after start_date" });
    }

    if (is_active) {
      await Semester.update({ is_active: false }, { where: {}, transaction: t });
    }

    const semester = await Semester.create(
      { academic_year, term, start_date, end_date, add_drop_deadline, is_active },
      { transaction: t }
    );

    await t.commit();
    return res.status(201).json({ success: true, data: semester });
  } catch (error) {
    await t.rollback();
    if (error.name === "SequelizeUniqueConstraintError") {
      return res.status(409).json({ success: false, code: "SEMESTER_EXISTS", message: "Semester term already exists for this academic year" });
    }
    console.error("CreateSemester Error:", error);
    return res.status(500).json({ success: false, code: "INTERNAL_ERROR", message: "Internal server error" });
  }
};

export const updateSemester = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { id } = req.params;
    const { academic_year, term, start_date, end_date, add_drop_deadline } = req.body;

    const semester = await Semester.findByPk(id, { transaction: t });
    if (!semester) {
      await t.rollback();
      return res.status(404).json({ success: false, code: "SEMESTER_NOT_FOUND", message: "Semester not found" });
    }

    if (req.body.is_active !== undefined) {
      await t.rollback();
      return res.status(400).json({ success: false, code: "INVALID_FIELD", message: "Use PATCH /:id/activate or PATCH /:id/close to change is_active" });
    }

    const updateData = {};
    if (academic_year !== undefined) updateData.academic_year = academic_year;
    if (term !== undefined) updateData.term = term;
    if (start_date !== undefined) updateData.start_date = start_date;
    if (end_date !== undefined) updateData.end_date = end_date;
    if (add_drop_deadline !== undefined) updateData.add_drop_deadline = add_drop_deadline;

    if (start_date && end_date && new Date(end_date) <= new Date(start_date)) {
      await t.rollback();
      return res.status(400).json({ success: false, code: "INVALID_DATE_RANGE", message: "end_date must be after start_date" });
    }

    await semester.update(updateData, { transaction: t });

    await logSemesterAudit(req.user?.uid, req.user?.role, "UPDATE_SEMESTER", id, updateData);

    await t.commit();
    return res.json({ success: true, message: "Semester updated successfully", data: semester });
  } catch (error) {
    await t.rollback();
    console.error("UpdateSemester Error:", error);
    return res.status(500).json({ success: false, code: "INTERNAL_ERROR", message: "Internal server error" });
  }
};

export const activateSemester = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { id } = req.params;

    // Check role: Admin, Central Registrar, or College Registrar can activate semesters
    const userRole = req.user?.role;
    const isAdmin = userRole === "Admin";
    const isCentral = isCentralRegistrar(req.user);
    const isCollegeReg = isCollegeRegistrar(req.user);

    if (!isAdmin && !isCentral && !isCollegeReg) {
      await t.rollback();
      return res.status(403).json({ success: false, code: "ACCESS_DENIED", message: "Access denied. Admins and Registrars can activate semesters." });
    }

    const semester = await Semester.findByPk(id, { transaction: t });
    if (!semester) {
      await t.rollback();
      return res.status(404).json({ success: false, code: "SEMESTER_NOT_FOUND", message: "Semester not found" });
    }

    await Semester.update({ is_active: false }, { where: {}, transaction: t });
    await semester.update({ is_active: true }, { transaction: t });

    await logSemesterAudit(req.user?.uid, req.user?.role, "ACTIVATE_SEMESTER", id, { academic_year: semester.academic_year, term: semester.term });

    await t.commit();
    return res.json({ success: true, message: "Semester activated", data: semester });
  } catch (error) {
    await t.rollback();
    console.error("ActivateSemester Error:", error);
    return res.status(500).json({ success: false, code: "INTERNAL_ERROR", message: "Internal server error" });
  }
};

export const closeSemester = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { id } = req.params;

    const userRole = req.user?.role;
    const isAdmin = userRole === "Admin";
    const isCentral = isCentralRegistrar(req.user);
    const isCollegeReg = isCollegeRegistrar(req.user);

    if (!isAdmin && !isCentral && !isCollegeReg) {
      await t.rollback();
      return res.status(403).json({ success: false, code: "ACCESS_DENIED", message: "Access denied. Admins and Registrars can close semesters." });
    }

    const semester = await Semester.findByPk(id, { transaction: t });
    if (!semester) {
      await t.rollback();
      return res.status(404).json({ success: false, code: "SEMESTER_NOT_FOUND", message: "Semester not found" });
    }

    if (!semester.is_active) {
      await t.rollback();
      return res.status(400).json({ success: false, code: "SEMESTER_ALREADY_CLOSED", message: "Semester is already closed" });
    }

    await semester.update({ is_active: false }, { transaction: t });

    await logSemesterAudit(req.user?.uid, req.user?.role, "CLOSE_SEMESTER", id, { academic_year: semester.academic_year, term: semester.term });

    await t.commit();
    return res.json({ success: true, message: "Semester closed successfully", data: semester });
  } catch (error) {
    await t.rollback();
    console.error("CloseSemester Error:", error);
    return res.status(500).json({ success: false, code: "INTERNAL_ERROR", message: "Internal server error" });
  }
};
