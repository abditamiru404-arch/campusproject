import bcrypt from "bcrypt";
import {
  sequelize,
  User,
  Role,
  College,
  Department,
  Semester,
  Registrar,
  Faculty,
  Student,
  Admin,
  AuditLog,
} from "../model/index.js";

const logAdminAction = async (req, action, target_entity, target_id, details, transaction = null) => {
  try {
    await AuditLog.create(
      {
        actor_user_id: req.user.uid,
        actor_role: req.user.role,
        action,
        target_entity,
        target_id: target_id ? String(target_id) : null,
        details: details || null,
      },
      transaction ? { transaction } : undefined
    );
  } catch (err) {
    console.error("AuditLog Error:", err.message);
  }
};

export const getAdminGovernanceOverview = async (req, res) => {
  try {
    const [collegesCount, departmentsCount, usersCount, activeSemester, recentLogs] = await Promise.all([
      College.count(),
      Department.count(),
      User.count(),
      Semester.findOne({ where: { is_active: true }, attributes: ["semester_id", "academic_year", "term", "add_drop_deadline"] }),
      AuditLog.findAll({ order: [["createdAt", "DESC"]], limit: 5 }).catch(() => []),
    ]);

    return res.json({
      success: true,
      summary: {
        colleges_count: collegesCount,
        departments_count: departmentsCount,
        users_count: usersCount,
        active_semester: activeSemester,
      },
      recentLogs,
    });
  } catch (error) {
    console.error("GetAdminGovernanceOverview Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const getAdminUsers = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 25));
    const offset = (page - 1) * limit;

    const { count, rows } = await User.findAndCountAll({
      attributes: ["user_id", "username", "role_id", "status"],
      include: [{ model: Role, attributes: ["role_name"] }],
      order: [["user_id", "DESC"]],
      limit,
      offset,
    });

    return res.json({
      success: true,
      data: rows,
      pagination: { total: count, page, limit, totalPages: Math.ceil(count / limit) },
    });
  } catch (error) {
    console.error("GetAdminUsers Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const provisionUser = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { username, password, role_name, full_name, email, phone, college_id, department_id, scope_type } = req.body;

    const role = await Role.findOne({ where: { role_name }, transaction: t });
    if (!role) {
      await t.rollback();
      return res.status(400).json({ success: false, message: `Role '${role_name}' not found` });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = await User.create(
      { username, password: hashedPassword, role_id: role.role_id, status: "active" },
      { transaction: t }
    );

    if (role_name === "Registrar") {
      await Registrar.create(
        {
          registrar_id: username,
          user_id: newUser.user_id,
          scope_type: scope_type || (college_id ? "COLLEGE" : "CENTRAL"),
          college_id: scope_type === "CENTRAL" ? null : college_id || null,
          full_name,
          email,
          phone: phone || null,
        },
        { transaction: t }
      );
    } else if (role_name === "Faculty") {
      await Faculty.create(
        {
          faculty_id: username,
          user_id: newUser.user_id,
          course_id: department_id || "ECEG",
          name: full_name,
          email,
          phone: phone || "+251900000000",
        },
        { transaction: t }
      );
    } else if (role_name === "Admin") {
      await Admin.create(
        {
          admin_id: username,
          user_id: newUser.user_id,
          course_id: "ECEG",
          name: full_name,
          email,
          contact_number: phone || "+251900000000",
        },
        { transaction: t }
      );
    }

    await logAdminAction(
      req,
      "PROVISION_USER",
      "User",
      newUser.user_id,
      `Provisioned ${username} as ${role_name} (college=${college_id || "ALL"}, dept=${department_id || "N/A"})`,
      t
    );

    await t.commit();
    return res.status(201).json({
      success: true,
      message: "User provisioned successfully",
      data: { user_id: newUser.user_id, username: newUser.username, role: role_name },
    });
  } catch (error) {
    await t.rollback();
    if (error.name === "SequelizeUniqueConstraintError") {
      return res.status(409).json({ success: false, message: "Username or email already exists" });
    }
    if (error.name === "SequelizeValidationError") {
      return res.status(400).json({ success: false, message: error.errors?.[0]?.message || error.message });
    }
    console.error("ProvisionUser Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const toggleUserStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const user = await User.findByPk(id);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }
    if (Number(id) === Number(req.user.uid) && status === "inactive") {
      return res.status(400).json({ success: false, message: "You cannot deactivate your own active admin account" });
    }

    await user.update({ status });
    await logAdminAction(req, "UPDATE_USER_STATUS", "User", id, `Set user ${user.username} status to ${status}`);
    return res.json({ success: true, message: `User status updated to ${status}`, data: { user_id: user.user_id, status } });
  } catch (error) {
    console.error("ToggleUserStatus Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { username, email, role_name, college_id, department_id, scope_type } = req.body;

    const user = await User.findByPk(id, { include: [{ model: Role }] });
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    // Prevent self-role escalation
    if (role_name && Number(id) === Number(req.user.uid)) {
      return res.status(403).json({ success: false, message: "You cannot change your own role" });
    }

    const updateData = {};
    if (username !== undefined) updateData.username = username;
    if (email !== undefined) updateData.email = email;

    if (Object.keys(updateData).length > 0) {
      await user.update(updateData);
    }

    // Handle role change
    if (role_name) {
      const role = await Role.findOne({ where: { role_name } });
      if (!role) {
        return res.status(400).json({ success: false, message: `Role '${role_name}' not found` });
      }
      await user.update({ role_id: role.role_id });
    }

    // Handle registrar scope updates
    if (role_name === "Registrar" || (user.Role && user.Role.role_name === "Registrar")) {
      const registrar = await Registrar.findOne({ where: { user_id: user.user_id } });
      if (registrar) {
        const regUpdate = {};
        if (scope_type !== undefined) regUpdate.scope_type = scope_type;
        if (college_id !== undefined) regUpdate.college_id = scope_type === "CENTRAL" ? null : college_id;
        if (Object.keys(regUpdate).length > 0) {
          await registrar.update(regUpdate);
        }
      }
    }

    await logAdminAction(req, "UPDATE_USER", "User", id, `Updated user ${user.username}`);
    return res.json({ success: true, message: "User updated successfully", data: { user_id: user.user_id, username: user.username } });
  } catch (error) {
    console.error("UpdateUser Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const getAuditLogs = async (req, res) => {
  try {
    const logs = await AuditLog.findAll({
      order: [["createdAt", "DESC"]],
      limit: 100,
    });
    return res.json({ success: true, data: logs });
  } catch (error) {
    console.error("GetAuditLogs Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};
