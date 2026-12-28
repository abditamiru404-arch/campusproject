import { College, Department, Faculty, AuditLog } from "../model/index.js";

const logAudit = async (actorUserId, actorRole, action, targetEntity, targetId, details) => {
  try {
    await AuditLog.create({
      actor_user_id: actorUserId,
      actor_role: actorRole,
      action,
      target_entity: targetEntity,
      target_id: targetId,
      details: details ? JSON.stringify(details) : null,
    });
  } catch (err) {
    console.error("Audit log write failed:", err);
  }
};

export const getColleges = async (req, res) => {
  try {
    const where = { is_active: true };
    // College Registrar scope: only see their assigned college
    if (req.resolvedCollegeId) {
      where.college_id = req.resolvedCollegeId;
    }
    const colleges = await College.findAll({
      where,
      include: [
        { model: Faculty, as: "Dean", attributes: ["faculty_id", "name", "email"], required: false },
        { model: Department, attributes: ["department_id", "department_code", "department_name", "is_active"], required: false },
      ],
      order: [["college_name", "ASC"]],
    });
    return res.json({ success: true, data: colleges });
  } catch (error) {
    console.error("GetColleges Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const createCollege = async (req, res) => {
  try {
    const { college_id, college_code, college_name, dean_faculty_id } = req.body;
    const college = await College.create({
      college_id,
      college_code: college_code || college_id,
      college_name,
      dean_faculty_id: dean_faculty_id || null,
      is_active: true,
    });
    await logAudit(
      req.user?.uid,
      req.user?.role,
      "CREATE_COLLEGE",
      "College",
      college_id,
      { college_code, college_name, dean_faculty_id }
    );
    return res.status(201).json({ success: true, data: college });
  } catch (error) {
    if (error.name === "SequelizeUniqueConstraintError") {
      return res.status(409).json({ success: false, message: "College ID, code, or name already exists" });
    }
    console.error("CreateCollege Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const updateCollege = async (req, res) => {
  try {
    const { id } = req.params;
    const college = await College.findByPk(id);
    if (!college) {
      return res.status(404).json({ success: false, message: "College not found" });
    }
    const { college_code, college_name, dean_faculty_id } = req.body;
    const previous = { college_code: college.college_code, college_name: college.college_name, dean_faculty_id: college.dean_faculty_id };
    await college.update({
      ...(college_code !== undefined && { college_code }),
      ...(college_name !== undefined && { college_name }),
      ...(dean_faculty_id !== undefined && { dean_faculty_id }),
    });
    await logAudit(
      req.user?.uid,
      req.user?.role,
      "UPDATE_COLLEGE",
      "College",
      id,
      { previous, updated: { college_code, college_name, dean_faculty_id } }
    );
    return res.json({ success: true, data: college });
  } catch (error) {
    console.error("UpdateCollege Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const toggleCollegeStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { is_active } = req.body;
    const college = await College.findByPk(id);
    if (!college) {
      return res.status(404).json({ success: false, message: "College not found" });
    }
    await college.update({ is_active: is_active !== undefined ? is_active : !college.is_active });
    await logAudit(
      req.user?.uid,
      req.user?.role,
      college.is_active === false ? "DEACTIVATE_COLLEGE" : "ACTIVATE_COLLEGE",
      "College",
      id,
      { is_active: college.is_active }
    );
    return res.json({ success: true, message: `College ${college.is_active ? "activated" : "deactivated"}`, data: college });
  } catch (error) {
    console.error("ToggleCollegeStatus Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const deleteCollege = async (req, res) => {
  try {
    const { id } = req.params;
    const college = await College.findByPk(id);
    if (!college) {
      return res.status(404).json({ success: false, message: "College not found" });
    }

    const dependentDepartments = await Department.count({ where: { college_id: id } });
    if (dependentDepartments > 0) {
      return res.status(400).json({
        success: false,
        code: "HAS_DEPENDENTS",
        message: `Cannot delete college: ${dependentDepartments} department(s) still belong to it. Deactivate or reassign departments first.`,
      });
    }

    await college.destroy();
    await logAudit(
      req.user?.uid,
      req.user?.role,
      "DELETE_COLLEGE",
      "College",
      id,
      { college_name: college.college_name, college_code: college.college_code }
    );
    return res.json({ success: true, message: "College deleted successfully" });
  } catch (error) {
    console.error("DeleteCollege Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};
