import bcrypt from "bcrypt";
import {
  sequelize,
  User,
  Role,
  College,
  Department,
  Course,
  Semester,
  Registrar,
  Faculty,
  Student,
  Admin,
  AuditLog,
} from "../model/index.js";
import { isAdminUser, isFacultyUser, isRegistrarUser, isStudentUser } from "../middleware/scopeMiddleware.js";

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

const resolveCourseBinding = async (departmentId, courseId, transaction) => {
  if (courseId) {
    const course = await Course.findOne({
      where: { course_id: courseId, ...(departmentId ? { department_id: departmentId } : {}) },
      attributes: ["course_id", "department_id"],
      transaction,
    });
    if (!course) {
      const error = new Error("Course does not belong to the selected department");
      error.statusCode = 400;
      throw error;
    }
    return course;
  }
  if (!departmentId) return null;

  const courses = await Course.findAll({
    where: { department_id: departmentId },
    attributes: ["course_id", "department_id"],
    transaction,
  });
  if (courses.length === 1) return courses[0];
  const error = new Error(courses.length === 0
    ? "No course is configured for this department"
    : "course_id is required when a department has multiple courses");
  error.statusCode = 400;
  throw error;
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

const profileGroups = [
  {
    model: Admin,
    matches: isAdminUser,
    attributes: ["user_id", "name", "email", "course_id", "contact_number"],
  },
  {
    model: Faculty,
    matches: isFacultyUser,
    attributes: ["user_id", "name", "email", "course_id", "phone"],
  },
  {
    model: Student,
    matches: isStudentUser,
    attributes: ["user_id", "student_id", "name", "email", "course_id", "department_id"],
  },
  {
    model: Registrar,
    matches: isRegistrarUser,
    attributes: ["user_id", "registrar_id", "full_name", "email", "college_id", "scope_type", "phone"],
  },
];

const addProfileFields = async (rows) => {
  const profiles = new Map();
  await Promise.all(
    profileGroups.map(async (group) => {
      const userIds = rows
        .filter((row) => group.matches(row.Role?.role_name))
        .map((row) => row.user_id)
        .filter(Boolean);
      if (!userIds.length) return;
      const records = await group.model.findAll({
        where: { user_id: userIds },
        attributes: group.attributes,
      });
      for (const record of records) profiles.set(String(record.user_id), record);
    })
  );

  return rows.map((row) => {
    const user = typeof row.toJSON === "function" ? row.toJSON() : { ...row };
    const profile = profiles.get(String(row.user_id));
    return {
      ...user,
      email: profile?.email || null,
      full_name: profile?.full_name || profile?.name || null,
      name: profile?.name || profile?.full_name || null,
      phone: profile?.phone || profile?.contact_number || null,
      college_id: profile?.college_id || null,
      department_id: profile?.department_id || null,
      course_id: profile?.course_id || null,
      scope_type: profile?.scope_type || null,
      student_id: profile?.student_id || null,
    };
  });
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

    const users = await addProfileFields(rows);
    return res.json({
      success: true,
      data: users,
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
    const { username, password, role_name, full_name, email, phone, college_id, department_id, course_id, scope_type } = req.body;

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
      const resolvedScope = scope_type || (college_id ? "COLLEGE" : "CENTRAL");
      if (resolvedScope === "COLLEGE" && !college_id) {
        await t.rollback();
        return res.status(400).json({ success: false, message: "A college registrar requires college_id" });
      }
      if (college_id && !await College.findByPk(college_id, { transaction: t })) {
        await t.rollback();
        return res.status(400).json({ success: false, message: "Invalid college_id" });
      }
      await Registrar.create(
        {
          registrar_id: username,
          user_id: newUser.user_id,
          scope_type: resolvedScope,
          college_id: resolvedScope === "CENTRAL" ? null : college_id,
          full_name,
          email,
          phone: phone || null,
        },
        { transaction: t }
      );
    } else if (role_name === "Faculty" || role_name === "Admin") {
      const course = await resolveCourseBinding(department_id, course_id, t);
      if (!course) {
        await t.rollback();
        return res.status(400).json({ success: false, message: "course_id or department_id is required for this role" });
      }
      if (role_name === "Faculty") {
        await Faculty.create(
          {
            faculty_id: username,
            user_id: newUser.user_id,
            course_id: course.course_id,
            name: full_name,
            email,
            phone: phone || "+251900000000",
          },
          { transaction: t }
        );
      } else {
        await Admin.create(
          {
            admin_id: username,
            user_id: newUser.user_id,
            course_id: course.course_id,
            name: full_name,
            email,
            contact_number: phone || "+251900000000",
          },
          { transaction: t }
        );
      }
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
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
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
    const { username, email, role_name, college_id, scope_type } = req.body;

    const user = await User.findByPk(id, { include: [{ model: Role }] });
    if (!user) return res.status(404).json({ success: false, message: "User not found" });

    const currentRole = user.Role?.role_name;
    if (role_name && role_name !== currentRole) {
      const message = Number(id) === Number(req.user.uid)
        ? "You cannot change your own role"
        : "Role changes require recreating the profile; update the account through provisioning instead";
      return res.status(Number(id) === Number(req.user.uid) ? 403 : 400).json({ success: false, message });
    }

    if (username !== undefined) await user.update({ username });

    if (email !== undefined) {
      const ProfileModel = profileGroups.find((group) => group.matches(currentRole))?.model || null;
      const profile = ProfileModel
        ? await ProfileModel.findOne({ where: { user_id: user.user_id } })
        : null;
      if (!profile) return res.status(400).json({ success: false, message: "User profile not found" });
      await profile.update({ email });
    }

    if (isRegistrarUser(currentRole)) {
      const registrar = await Registrar.findOne({ where: { user_id: user.user_id } });
      if (registrar) {
        const hasCollegeUpdate = college_id !== undefined;
        const normalizedCollege = hasCollegeUpdate && college_id !== null && String(college_id).trim() !== ""
          ? String(college_id).trim()
          : null;
        const nextScope = scope_type ?? (hasCollegeUpdate && !normalizedCollege ? "CENTRAL" : registrar.scope_type);
        const nextCollege = nextScope === "CENTRAL"
          ? null
          : hasCollegeUpdate ? normalizedCollege : registrar.college_id;
        if (!["CENTRAL", "COLLEGE"].includes(nextScope)) {
          return res.status(400).json({ success: false, message: "Invalid registrar scope" });
        }
        if (nextScope === "COLLEGE" && !nextCollege) {
          return res.status(400).json({ success: false, message: "A college registrar requires college_id" });
        }
        if (nextCollege && !await College.findByPk(nextCollege)) {
          return res.status(400).json({ success: false, message: "Invalid college_id" });
        }
        await registrar.update({ scope_type: nextScope, college_id: nextCollege });
      }
    }

    await logAdminAction(req, "UPDATE_USER", "User", id, `Updated user ${user.username}`);
    return res.json({ success: true, message: "User updated successfully", data: { user_id: user.user_id, username: user.username } });
  } catch (error) {
    if (error.name === "SequelizeUniqueConstraintError") {
      return res.status(409).json({ success: false, message: "Username or email already exists" });
    }
    if (error.name === "SequelizeValidationError") {
      return res.status(400).json({ success: false, message: error.errors?.[0]?.message || error.message });
    }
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
