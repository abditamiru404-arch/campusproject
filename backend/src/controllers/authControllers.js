// src/controllers/authController.js
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import { Sequelize } from "sequelize";
import { User, Role, Admin, Faculty, Student, Registrar, College, Department, Course } from "../model/index.js";
import { isSelfServiceRole } from "../policies/registrationPolicy.js";
import { sequelize } from "../config/db.js";
import { isAdminUser, isCentralRegistrar, isDepartmentHead, isFacultyUser, isRegistrarUser, isStudentUser } from "../middleware/scopeMiddleware.js";
import { SESSION_COOKIE_MAX_AGE_MS, SESSION_JWT_EXPIRES_IN } from "../config/session.js";

const findDepartmentForCourse = async (courseId, options = {}) => {
  if (!courseId) return null;
  const course = await Course.findOne({
    where: { course_id: courseId },
    attributes: ["department_id"],
    ...(options.transaction ? { transaction: options.transaction } : {}),
  });
  if (!course?.department_id) return null;
  return Department.findOne({
    where: { department_id: course.department_id },
    ...options,
  });
};

const findDepartmentForStudent = async (student, options = {}) => {
  if (student?.department_id) {
    return Department.findOne({
      where: { department_id: student.department_id },
      ...options,
    });
  }
  return findDepartmentForCourse(student?.course_id, options);
};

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
    let student_id = null;
    let is_department_head = false;
    let head_department_id = null;
    let department_name = null;
    const role = user.Role.role_name;

    if (isAdminUser(role)) {
      courseData = await Admin.findOne({
        where: { user_id: user.user_id },
        attributes: ["course_id", "name"],
      });
    } else if (isRegistrarUser(role)) {
      courseData = await Registrar.findOne({
        where: { user_id: user.user_id },
        attributes: ["registrar_id", "scope_type", "college_id", "full_name"],
        include: [{ model: College, attributes: ["college_name"], required: false }],
      });
      scope_type = isCentralRegistrar({ role, scope_type: courseData?.scope_type }) ? "CENTRAL" : courseData?.scope_type || "COLLEGE";
      college_id = courseData?.college_id || null;
      college_name = courseData?.College?.college_name || null;
    } else if (isFacultyUser(role)) {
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
      const dept = headDept || await findDepartmentForCourse(courseData?.course_id, {
        attributes: ["department_id", "department_name", "college_id"],
        include: [{ model: College, attributes: ["college_name"], required: false }],
      });
      if (headDept || isDepartmentHead(role)) {
        is_department_head = true;
        head_department_id = dept?.department_id || null;
        department_name = dept?.department_name || null;
        college_id = dept?.college_id || null;
        college_name = dept?.College?.college_name || null;
      } else if (dept) {
        department_name = dept.department_name || null;
        college_id = dept.college_id || null;
        college_name = dept.College?.college_name || null;
      }
    } else if (isStudentUser(role)) {
      courseData = await Student.findOne({
        where: { user_id: user.user_id },
        attributes: ["student_id", "course_id", "department_id", "name"],
      });
      student_id = courseData?.student_id || null;
      const dept = await findDepartmentForStudent(courseData, {
        attributes: ["department_id", "department_name", "college_id"],
        include: [{ model: College, attributes: ["college_name"], required: false }],
      });
      if (dept) {
        college_id = dept.college_id || null;
        college_name = dept.College?.college_name || null;
      }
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
        student_id,
        is_department_head,
        head_department_id,
        name,
      },
      process.env.JWT_SECRET,
      { expiresIn: SESSION_JWT_EXPIRES_IN }
    );

    //  Store token in HttpOnly Cookie
    res.cookie("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: SESSION_COOKIE_MAX_AGE_MS,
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
      role,
      name,
      course_id,
      scope_type,
      college_id,
      college_name,
      faculty_id,
      student_id,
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
  const username = String(req.body?.username || "").trim();
  const password = req.body?.password;
  const requestedRole = String(req.body?.role_name || "").trim().toLowerCase();

  if (username.length < 3 || !password || password.length < 6 || !requestedRole) {
    return res.status(400).json({ success: false, message: "Username, password (6+ characters), and role are required" });
  }
  if (!isSelfServiceRole(requestedRole)) {
    return res.status(403).json({
      success: false,
      code: "REGISTRATION_NOT_ALLOWED",
      message: "Self-registration is only available for student and faculty accounts. Please contact an administrator to create other account types.",
    });
  }

  const t = await sequelize.transaction();
  try {
    const role = await Role.findOne({
      where: Sequelize.where(Sequelize.fn("LOWER", Sequelize.col("role_name")), requestedRole),
      transaction: t,
    });
    if (!role) {
      const error = new Error("Invalid role name");
      error.statusCode = 400;
      throw error;
    }

    const {
      name,
      full_name,
      email,
      phone,
      dob,
      gender,
      course_id,
      department_id,
      admission_year,
      year_of_study,
    } = req.body;
    const displayName = String(full_name || name || "").trim();

    let course = null;
    if (course_id) {
      course = await Course.findOne({
        where: { course_id, ...(department_id ? { department_id } : {}) },
        transaction: t,
      });
    } else if (department_id) {
      const courses = await Course.findAll({ where: { department_id }, transaction: t });
      if (courses.length === 1) course = courses[0];
    }
    if (!course) {
      const error = new Error("A valid course_id is required (or a department with exactly one course)");
      error.statusCode = 400;
      throw error;
    }

    const existingUser = await User.findOne({ where: { username }, transaction: t });
    if (existingUser) {
      const error = new Error("User already exists");
      error.statusCode = 409;
      throw error;
    }

    const canonicalRole = String(role.role_name).toLowerCase();
    let profile;
    if (canonicalRole === "faculty") {
      if (!displayName || !email || !phone) {
        const error = new Error("Full name, email, phone, and course are required for faculty registration");
        error.statusCode = 400;
        throw error;
      }
    } else if (canonicalRole === "student") {
      if (!displayName || !email || !dob || !gender || !admission_year || !year_of_study) {
        const error = new Error("Full name, email, date of birth, gender, admission year, year of study, and course are required");
        error.statusCode = 400;
        throw error;
      }
      if (!["Male", "Female", "Other"].includes(gender) || !["FY", "SY", "TY", "LY"].includes(year_of_study)) {
        const error = new Error("Invalid gender or year of study");
        error.statusCode = 400;
        throw error;
      }
      if (Number(admission_year) < 2000 || Number(admission_year) > 2040) {
        const error = new Error("Admission year must be between 2000 and 2040");
        error.statusCode = 400;
        throw error;
      }
    } else {
      const error = new Error("This role cannot be self-registered");
      error.statusCode = 403;
      throw error;
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = await User.create(
      { username, password: hashedPassword, role_id: role.role_id, status: "active" },
      { transaction: t }
    );

    if (canonicalRole === "faculty") {
      profile = await Faculty.create(
        {
          faculty_id: username,
          user_id: newUser.user_id,
          course_id: course.course_id,
          name: displayName,
          email,
          phone,
        },
        { transaction: t }
      );
    } else {
      profile = await Student.create(
        {
          student_id: username,
          user_id: newUser.user_id,
          department_id: course.department_id,
          course_id: course.course_id,
          name: displayName,
          dob,
          gender,
          email,
          admission_year: Number(admission_year),
          year_of_study,
        },
        { transaction: t }
      );
    }

    const token = jwt.sign(
      {
        uid: newUser.user_id,
        role: role.role_name,
        course_id: course.course_id,
        name: displayName,
        ...(canonicalRole === "faculty" ? { faculty_id: profile.faculty_id } : { student_id: profile.student_id }),
      },
      process.env.JWT_SECRET,
      { expiresIn: SESSION_JWT_EXPIRES_IN }
    );
    res.cookie("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: SESSION_COOKIE_MAX_AGE_MS,
    });
    await t.commit();

    return res.json({
      message: "Registration successful. Your profile is ready.",
      role: role.role_name,
      user_id: newUser.user_id,
      username: newUser.username,
      course_id: course.course_id,
      name: displayName,
      redirectTo: canonicalRole === "faculty" ? "/faculty/dashboard" : "/student/dashboard",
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
    console.error("Registration Error:", error);
    return res.status(500).json({ message: "Internal server error" });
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

    let college_id = null;
    let college_name = null;

    if (isAdminUser(role)) {
      profile = await Admin.findOne({ where: { user_id: user.user_id }, attributes: ["course_id", "name"] });
    } else if (isRegistrarUser(role)) {
      profile = await Registrar.findOne({
        where: { user_id: user.user_id },
        attributes: ["registrar_id", "scope_type", "college_id", "full_name", "email"],
        include: [{ model: College, attributes: ["college_name"], required: false }],
      });
      college_id = profile?.college_id || null;
      college_name = profile?.College?.college_name || null;
    } else if (isFacultyUser(role)) {
      profile = await Faculty.findOne({ where: { user_id: user.user_id }, attributes: ["faculty_id", "course_id", "name", "email"] });
      faculty_id = profile?.faculty_id || null;
      const headDept = faculty_id
        ? await Department.findOne({
            where: { head_faculty_id: faculty_id },
            attributes: ["department_id", "department_name", "college_id"],
            include: [{ model: College, attributes: ["college_name"], required: false }],
          })
        : null;
      const dept = headDept || await findDepartmentForCourse(profile?.course_id, {
        attributes: ["department_id", "department_name", "college_id"],
        include: [{ model: College, attributes: ["college_name"], required: false }],
      });
      if (headDept || isDepartmentHead(role)) {
        is_department_head = true;
        head_department_id = dept?.department_id || null;
        department_name = dept?.department_name || null;
        college_id = dept?.college_id || null;
        college_name = dept?.College?.college_name || null;
      } else if (dept) {
        department_name = dept.department_name || null;
        college_id = dept.college_id || null;
        college_name = dept.College?.college_name || null;
      }
    } else if (isStudentUser(role)) {
      profile = await Student.findOne({ where: { user_id: user.user_id }, attributes: ["student_id", "course_id", "department_id", "name", "email", "academic_status"] });
      const dept = await findDepartmentForStudent(profile, {
        attributes: ["department_id", "department_name", "college_id"],
        include: [{ model: College, attributes: ["college_name"], required: false }],
      });
      if (dept) {
        college_id = dept.college_id || null;
        college_name = dept.College?.college_name || null;
      }
    }

    return res.json({
      user_id: user.user_id,
      username: user.username,
      role,
      course_id: profile?.course_id || req.user.course_id || null,
      scope_type: profile?.scope_type || req.user.scope_type || null,
      college_id: college_id || profile?.college_id || req.user.college_id || null,
      college_name: college_name || profile?.College?.college_name || null,
      faculty_id,
      student_id: profile?.student_id || req.user.student_id || null,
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