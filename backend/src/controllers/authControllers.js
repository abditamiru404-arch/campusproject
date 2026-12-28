// src/controllers/authController.js
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import { Sequelize } from "sequelize";
import { User, Role, Admin, Faculty, Student, Registrar, College, Department } from "../model/index.js";
import { isSelfServiceRole } from "../policies/registrationPolicy.js";

export const login = async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ message: "Username and password are required" });
    }

    const trimmedUsername = username.trim();
    const lower = trimmedUsername.toLowerCase();

    // Try direct username lookup first
    let user = await User.findOne({
      where: { username: trimmedUsername },
      attributes: ["user_id", "username", "password", "role_id", "status"],
      include: [
        {
          model: Role,
          attributes: ["role_name"],
        },
      ],
    });

    // If not found and input looks like a role name ("admin", "faculty", "student"),
    // try looking up by role instead of username to enable role-based login
    if (!user && (lower === "admin" || lower === "faculty" || lower === "student")) {
      user = await User.findOne({
        include: [
          {
            model: Role,
            where: { role_name: lower === "admin" ? "Admin" : lower === "faculty" ? "Faculty" : "Student" },
          },
        ],
        attributes: ["user_id", "username", "password", "role_id", "status"],
      });
    }

    // If still not found and it was a role-based attempt, try trimmed username lookup
    if (!user && lower !== trimmedUsername) {
      user = await User.findOne({
        where: { username: trimmedUsername },
        attributes: ["user_id", "username", "password", "role_id", "status"],
        include: [
          {
            model: Role,
            attributes: ["role_name"],
          },
        ],
      });
    }

    if (!user) return res.status(404).json({ message: "User not found" });

    const isValid = await bcrypt.compare(password, user.password);
    if (!isValid)
      return res.status(401).json({ message: "Invalid credentials" });

    if (user.status === "inactive") {
      return res.status(403).json({
        success: false,
        code: "ACCOUNT_INACTIVE",
        message: "This account is inactive. Contact the SIS administrator.",
      });
    }

    let courseData = null;
    let scope_type = null;
    let college_id = null;
    let college_name = null;
    let faculty_id = null;
    let is_department_head = false;
    let head_department_id = null;
    let department_name = null;
    const role = user.Role.role_name;

    if (role === "Admin") {
      courseData = await Admin.findOne({
        where: { user_id: user.user_id },
        attributes: ["course_id", "name"],
      });
    } else if (role === "Registrar" || role === "central_registrar" || role === "college_registrar") {
      courseData = await Registrar.findOne({
        where: { user_id: user.user_id },
        attributes: ["registrar_id", "scope_type", "college_id", "full_name"],
        include: [{ model: College, attributes: ["college_name"], required: false }],
      });
      scope_type = role === "central_registrar" ? "CENTRAL" : courseData?.scope_type || "COLLEGE";
      college_id = courseData?.college_id || null;
      college_name = courseData?.College?.college_name || null;
    } else if (role === "Faculty" || role === "faculty" || role === "DepartmentHead" || role === "department_head") {
      courseData = await Faculty.findOne({
        where: { user_id: user.user_id },
        attributes: ["faculty_id", "course_id", "name"],
      });
      faculty_id = courseData?.faculty_id || null;
      const headDept = faculty_id
        ? await Department.findOne({
            where: { head_faculty_id: faculty_id },
            attributes: ["department_id", "department_name", "college_id"],
            include: [{ model: College, attributes: ["college_name"], required: false }],
          })
        : null;
      if (headDept || role === "DepartmentHead" || role === "department_head") {
        is_department_head = true;
        head_department_id = headDept?.department_id || courseData?.course_id || null;
        department_name = headDept?.department_name || null;
        college_id = headDept?.college_id || null;
        college_name = headDept?.College?.college_name || null;
      } else if (courseData?.course_id) {
        const dept = await Department.findOne({
          where: { department_id: courseData.course_id },
          attributes: ["department_id", "department_name", "college_id"],
          include: [{ model: College, attributes: ["college_name"], required: false }],
        });
        department_name = dept?.department_name || null;
        college_id = dept?.college_id || null;
        college_name = dept?.College?.college_name || null;
      }
    } else if (role === "Student") {
      courseData = await Student.findOne({
        where: { user_id: user.user_id },
        attributes: ["course_id", "department_id", "name"],
      });
    }

    const course_id = courseData?.course_id || courseData?.department_id || null;
    const name = courseData?.name || courseData?.full_name || null;

    const token = jwt.sign(
      {
        uid: user.user_id,
        role,
        course_id,
        scope_type,
        college_id,
        faculty_id,
        is_department_head,
        head_department_id,
        name,
      },
      process.env.JWT_SECRET,
      { expiresIn: "2h" }
    );

    //  Store token in HttpOnly Cookie
    res.cookie("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 2 * 60 * 60 * 1000, // 2 hours
    });

    const roleRedirectMap = {
      Admin: "/admin/Dashboard",
      Registrar: "/registrar/dashboard",
      central_registrar: "/registrar/dashboard/central",
      college_registrar: "/registrar/dashboard/college",
      DepartmentHead: "/department-head/dashboard",
      department_head: "/department-head/dashboard",
      Faculty: "/faculty/dashboard",
      faculty: "/faculty/dashboard",
      Student: "/student/dashboard",
      // Cost-sharing managers: the panel exists in the router, the role just
      // had no landing page, so such an account fell through to the student
      // dashboard and was bounced to /unauthorized.
      FinanceOfficer: "/finance/dashboard",
      finance_officer: "/finance/dashboard",
      Finance: "/finance/dashboard",
    };

    const redirectTo = roleRedirectMap[role] || "/student/dashboard";

    return res.json({
      message: "Login successful",
      token,
      role,
      name,
      course_id,
      scope_type,
      college_id,
      college_name,
      faculty_id,
      is_department_head,
      head_department_id,
      department_name,
      redirectTo,
    });

  } catch (error) {
    console.error("Login Error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};

//logout code
export const logout = async(req, res) => {
  res.clearCookie("token", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });

  return res.json({ message: "Logged out successfully" });
};

// Register a new user
export const register = async (req, res) => {
  try {
    const { username, password, role_name } = req.body;

    if (!username || !password || !role_name) {
      return res.status(400).json({ message: "Username, password, and role are required" });
    }

    const requestedRole = String(role_name || "").trim().toLowerCase();

    if (!isSelfServiceRole(requestedRole)) {
      return res.status(403).json({
        success: false,
        code: "REGISTRATION_NOT_ALLOWED",
        message:
          "Self-registration is only available for student and faculty accounts. Please contact an administrator to create other account types.",
      });
    }

    // Find the role by role_name (case-insensitive — the codebase uses both
    // "Admin" and "admin" spellings across seeders, controllers and redirects).
    const role = await Role.findOne({
      where: Sequelize.where(Sequelize.fn("LOWER", Sequelize.col("role_name")), requestedRole),
    });
    if (!role) {
      return res.status(400).json({ success: false, message: "Invalid role name" });
    }

    // Check if user already exists
    const existingUser = await User.findOne({ where: { username } });
    if (existingUser) {
      return res.status(400).json({ message: "User already exists" });
    }

    // Hash the password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create the user
    const newUser = await User.create({
      username,
      password: hashedPassword,
      role_id: role.role_id,
      status: "active",
    });

    // Generate token for immediate login
    const token = jwt.sign(
      {
        uid: newUser.user_id,
        role: role.role_name,
        course_id: null,
        name: null,
      },
      process.env.JWT_SECRET,
      { expiresIn: "2h" }
    );

    // Store token in HttpOnly Cookie
    res.cookie("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 2 * 60 * 60 * 1000, // 2 hours
    });

    return res.json({
      message: "Registration successful. User created and logged in.",
      role: role.role_name,
      user_id: newUser.user_id,
      username: newUser.username,
      course_id: null,
      redirectTo: role.role_name === "Admin" ? "/admin/Dashboard" : role.role_name === "Faculty" ? "/faculty/dashboard" : "/student/dashboard",
    });
  } catch (error) {
    console.error("Registration Error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};

// Return authenticated user's fresh profile & role from DB
export const getMe = async (req, res) => {
  try {
    const user = await User.findByPk(req.user.uid, {
      attributes: ["user_id", "username", "status"],
      include: [{ model: Role, attributes: ["role_name"] }],
    });

    if (!user || user.status === "inactive") {
      return res.status(401).json({
        success: false,
        code: "SESSION_EXPIRED",
        message: "Your session has expired. Please sign in again.",
      });
    }

    const role = user.Role?.role_name || req.user.role;
    let profile = null;

    let is_department_head = false;
    let head_department_id = null;
    let department_name = null;
    let faculty_id = null;

    if (role === "Admin") {
      profile = await Admin.findOne({ where: { user_id: user.user_id }, attributes: ["course_id", "name"] });
    } else if (role === "Registrar" || role === "central_registrar" || role === "college_registrar") {
      profile = await Registrar.findOne({
        where: { user_id: user.user_id },
        attributes: ["registrar_id", "scope_type", "college_id", "full_name", "email"],
        include: [{ model: College, attributes: ["college_name"], required: false }],
      });
    } else if (role === "Faculty" || role === "faculty" || role === "DepartmentHead" || role === "department_head") {
      profile = await Faculty.findOne({ where: { user_id: user.user_id }, attributes: ["faculty_id", "course_id", "name", "email"] });
      faculty_id = profile?.faculty_id || null;
      const headDept = faculty_id
        ? await Department.findOne({
            where: { head_faculty_id: faculty_id },
            attributes: ["department_id", "department_name", "college_id"],
          })
        : null;
      if (headDept || role === "DepartmentHead" || role === "department_head") {
        is_department_head = true;
        head_department_id = headDept?.department_id || profile?.course_id || null;
        department_name = headDept?.department_name || null;
      } else if (profile?.course_id) {
        const dept = await Department.findOne({
          where: { department_id: profile.course_id },
          attributes: ["department_name"],
        });
        department_name = dept?.department_name || null;
      }
    } else if (role === "Student") {
      profile = await Student.findOne({ where: { user_id: user.user_id }, attributes: ["student_id", "course_id", "department_id", "name", "email", "academic_status"] });
    }

    return res.json({
      user_id: user.user_id,
      username: user.username,
      role,
      course_id: profile?.course_id || req.user.course_id || null,
      scope_type: profile?.scope_type || req.user.scope_type || null,
      college_id: profile?.college_id || req.user.college_id || null,
      college_name: profile?.College?.college_name || null,
      faculty_id,
      is_department_head,
      head_department_id,
      department_name,
      name: profile?.name || profile?.full_name || req.user.name || null,
      profile,
    });
  } catch (error) {
    console.error("GetMe Error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};