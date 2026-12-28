import { Department, Faculty, College, Student, Course, AuditLog } from "../model/index.js";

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

export const getDepartments = async (req, res) => {
  try {
    const where = { is_active: true };
    if (req.query.college_id) {
      where.college_id = req.query.college_id;
    }
    if (req.resolvedCollegeId) {
      where.college_id = req.resolvedCollegeId;
    }

    const departments = await Department.findAll({
      where,
      include: [
        {
          model: Faculty,
          as: "DepartmentHead",
          attributes: ["faculty_id", "name", "email"],
          required: false,
        },
        {
          model: College,
          attributes: ["college_id", "college_code", "college_name"],
          required: false,
        },
      ],
      order: [["department_name", "ASC"]],
    });
    return res.json({ success: true, data: departments });
  } catch (error) {
    console.error("GetDepartments Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const createDepartment = async (req, res) => {
  try {
    const { department_id, department_code, department_name, college_id, head_faculty_id } = req.body;
    const dept = await Department.create({
      department_id,
      department_code: department_code || department_id,
      department_name,
      college_id: college_id || null,
      head_faculty_id: head_faculty_id || null,
      is_active: true,
    });
    await logAudit(
      req.user?.uid,
      req.user?.role,
      "CREATE_DEPARTMENT",
      "Department",
      department_id,
      { department_code, department_name, college_id, head_faculty_id }
    );
    return res.status(201).json({ success: true, data: dept });
  } catch (error) {
    if (error.name === "SequelizeUniqueConstraintError") {
      return res.status(409).json({ success: false, message: "Department ID or code already exists" });
    }
    console.error("CreateDepartment Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const updateDepartment = async (req, res) => {
  try {
    const { id } = req.params;
    const dept = await Department.findOne({ where: { department_id: id } });
    if (!dept) {
      return res.status(404).json({ success: false, message: "Department not found" });
    }
    const { department_code, department_name, college_id, head_faculty_id } = req.body;
    const previous = {
      department_code: dept.department_code,
      department_name: dept.department_name,
      college_id: dept.college_id,
      head_faculty_id: dept.head_faculty_id,
    };
    await dept.update({
      ...(department_code !== undefined && { department_code }),
      ...(department_name !== undefined && { department_name }),
      ...(college_id !== undefined && { college_id }),
      ...(head_faculty_id !== undefined && { head_faculty_id }),
    });
    await logAudit(
      req.user?.uid,
      req.user?.role,
      "UPDATE_DEPARTMENT",
      "Department",
      id,
      { previous, updated: { department_code, department_name, college_id, head_faculty_id } }
    );
    return res.json({ success: true, data: dept });
  } catch (error) {
    console.error("UpdateDepartment Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const toggleDepartmentStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { is_active } = req.body;
    const dept = await Department.findOne({ where: { department_id: id } });
    if (!dept) {
      return res.status(404).json({ success: false, message: "Department not found" });
    }
    await dept.update({ is_active: is_active !== undefined ? is_active : !dept.is_active });
    await logAudit(
      req.user?.uid,
      req.user?.role,
      dept.is_active === false ? "DEACTIVATE_DEPARTMENT" : "ACTIVATE_DEPARTMENT",
      "Department",
      id,
      { is_active: dept.is_active }
    );
    return res.json({ success: true, message: `Department ${dept.is_active ? "activated" : "deactivated"}`, data: dept });
  } catch (error) {
    console.error("ToggleDepartmentStatus Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const deleteDepartment = async (req, res) => {
  try {
    const { id } = req.params;
    const dept = await Department.findOne({ where: { department_id: id } });
    if (!dept) {
      return res.status(404).json({ success: false, message: "Department not found" });
    }

    const dependentFaculty = await Faculty.count({ where: { department_id: dept.id } });
    const dependentStudents = await Student.count({ where: { department_id: dept.id } });
    const dependentCourses = await Course.count({ where: { department_id: dept.id } });

    const totalDependents = dependentFaculty + dependentStudents + dependentCourses;
    if (totalDependents > 0) {
      return res.status(400).json({
        success: false,
        code: "HAS_DEPENDENTS",
        message: `Cannot delete department: ${dependentFaculty} faculty, ${dependentStudents} student(s), and ${dependentCourses} course(s) still reference it. Deactivate or reassign dependents first.`,
      });
    }

    await dept.destroy();
    await logAudit(
      req.user?.uid,
      req.user?.role,
      "DELETE_DEPARTMENT",
      "Department",
      id,
      { department_name: dept.department_name, department_code: dept.department_code, college_id: dept.college_id }
    );
    return res.json({ success: true, message: "Department deleted successfully" });
  } catch (error) {
    console.error("DeleteDepartment Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};
