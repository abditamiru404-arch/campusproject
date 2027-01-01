import { Student } from "../model/Student.js";
import { Department } from "../model/Department.js";
import { isAdminUser, isFinanceUser, isRegistrarUser, isStudentUser, resolveCollegeScope } from "../middleware/scopeMiddleware.js";
import {
  CostSharingError,
  createAgreement,
  updateAgreement,
  listAgreements,
  getAgreementById,
  signAgreement,
  updateClearance,
  checkCostSharingClearance,
  getStudentCumulativeSummary,
} from "../services/costSharingService.js";

function isManager(user) {
  return isAdminUser(user) || isRegistrarUser(user) || isFinanceUser(user);
}

const requestedCollegeId = (req) => req.query?.college_id || req.body?.college_id || null;

/** Resolve a student's college through the department, never from client input. */
async function getStudentCollege(studentId) {
  const student = await Student.findOne({
    where: { student_id: studentId },
    attributes: ["student_id", "department_id"],
  });
  if (!student) {
    throw new CostSharingError("Student not found", 404, "STUDENT_NOT_FOUND");
  }
  if (!student.department_id) return { student, collegeId: null };
  const department = await Department.findOne({
    where: { department_id: student.department_id },
    attributes: ["college_id"],
  });
  return { student, collegeId: department?.college_id || null };
}

/** Enforce the manager's college boundary for every student-specific operation. */
async function assertManagerStudentScope(req, studentId) {
  if (!studentId) return null;
  const collegeId = resolveCollegeScope(req.user, requestedCollegeId(req));
  if (!collegeId) return null; // Admin, central registrar, or university finance scope
  const { collegeId: studentCollegeId } = await getStudentCollege(studentId);
  if (studentCollegeId !== collegeId) {
    throw new CostSharingError(
      "Access denied: student is outside your college scope",
      403,
      "FORBIDDEN_COLLEGE_SCOPE"
    );
  }
  return true;
}

async function assertManagerAgreementScope(req, agreement) {
  if (isManager(req.user)) await assertManagerStudentScope(req, agreement.student_id);
}

/** Return the allowed student ids for a scoped list, or null for global scope. */
async function getScopedStudentIds(req) {
  const collegeId = resolveCollegeScope(req.user, req.query?.college_id);
  if (!collegeId) return null;
  const departments = await Department.findAll({
    where: { college_id: collegeId },
    attributes: ["department_id"],
  });
  const departmentIds = departments.map((department) => department.department_id);
  const students = await Student.findAll({
    where: { department_id: departmentIds.length ? departmentIds : ["__NONE__"] },
    attributes: ["student_id"],
  });
  return students.map((student) => student.student_id);
}

async function resolveOwnedStudent(req) {
  if (!isStudentUser(req.user)) return null;
  return Student.findOne({
    where: { user_id: req.user.uid },
    attributes: ["student_id", "user_id"],
  });
}

function handleError(res, error) {
  if (error instanceof CostSharingError) {
    return res.status(error.statusCode).json({
      success: false,
      code: error.code,
      message: error.message,
      ...(error.details ? { details: error.details } : {}),
    });
  }
  if (error.statusCode === 401 || error.statusCode === 403) {
    return res.status(error.statusCode).json({
      success: false,
      code: error.statusCode === 401 ? "UNAUTHORIZED" : "FORBIDDEN_COLLEGE_SCOPE",
      message: error.message,
    });
  }
  if (error.name === "SequelizeUniqueConstraintError") {
    return res.status(409).json({
      success: false,
      code: "DUPLICATE_AGREEMENT",
      message: "A cost-sharing agreement already exists for this student and academic period",
    });
  }
  console.error("CostSharing Error:", error);
  return res.status(500).json({
    success: false,
    code: "INTERNAL_ERROR",
    message: "Internal server error",
  });
}

export const createCostSharingAgreement = async (req, res) => {
  try {
    if (!isManager(req.user)) {
      return res.status(403).json({
        success: false,
        code: "FORBIDDEN",
        message: "Only authorized Registrar, Admin, or Finance Officer roles may create agreements",
      });
    }
    await assertManagerStudentScope(req, req.body?.student_id);
    const agreement = await createAgreement(req.body || {}, req.user.uid);
    return res.status(201).json({ success: true, data: agreement });
  } catch (error) {
    return handleError(res, error);
  }
};

export const listCostSharingAgreements = async (req, res) => {
  try {
    if (!isManager(req.user)) {
      return res.status(403).json({
        success: false,
        code: "FORBIDDEN",
        message: "Access denied",
      });
    }
    const scopedStudentIds = await getScopedStudentIds(req);
    const query = req.query || {};
    const filters = { ...query };
    if (scopedStudentIds) {
      filters.student_id = query.student_id
        ? scopedStudentIds.includes(query.student_id)
          ? query.student_id
          : ["__NONE__"]
        : scopedStudentIds.length
          ? scopedStudentIds
          : ["__NONE__"];
    }
    const agreements = await listAgreements(filters);
    return res.json({ success: true, count: agreements.length, data: agreements });
  } catch (error) {
    return handleError(res, error);
  }
};

export const getCostSharingAgreement = async (req, res) => {
  try {
    const agreement = await getAgreementById(req.params.agreementId);
    await assertManagerAgreementScope(req, agreement);

    if (!isManager(req.user)) {
      const student = await resolveOwnedStudent(req);
      if (!student || student.student_id !== agreement.student_id) {
        return res.status(403).json({
          success: false,
          code: "FORBIDDEN",
          message: "You do not have permission to view this agreement",
        });
      }
    }

    return res.json({ success: true, data: agreement });
  } catch (error) {
    return handleError(res, error);
  }
};

export const updateCostSharingAgreement = async (req, res) => {
  try {
    if (!isManager(req.user)) {
      return res.status(403).json({
        success: false,
        code: "FORBIDDEN",
        message: "Only authorized Registrar, Admin, or Finance Officer roles may update agreements",
      });
    }
    const existing = await getAgreementById(req.params.agreementId);
    await assertManagerAgreementScope(req, existing);
    const agreement = await updateAgreement(req.params.agreementId, req.body || {}, req.user.uid);
    return res.json({ success: true, data: agreement });
  } catch (error) {
    return handleError(res, error);
  }
};

export const getStudentCostSharingAgreements = async (req, res) => {
  try {
    const { studentId } = req.params;
    if (isManager(req.user)) {
      await assertManagerStudentScope(req, studentId);
    } else {
      const student = await resolveOwnedStudent(req);
      if (!student || student.student_id !== studentId) {
        return res.status(403).json({
          success: false,
          code: "FORBIDDEN",
          message: "You do not have permission to view another student's agreements",
        });
      }
    }

    const agreements = await listAgreements({ ...req.query, student_id: studentId });
    return res.json({ success: true, count: agreements.length, data: agreements });
  } catch (error) {
    return handleError(res, error);
  }
};

export const getStudentCostSharingSummary = async (req, res) => {
  try {
    const { studentId } = req.params;
    if (isManager(req.user)) {
      await assertManagerStudentScope(req, studentId);
    } else {
      const student = await resolveOwnedStudent(req);
      if (!student || student.student_id !== studentId) {
        return res.status(403).json({
          success: false,
          code: "FORBIDDEN",
          message: "You do not have permission to view another student's cost-sharing summary",
        });
      }
    }

    const summary = await getStudentCumulativeSummary(studentId);
    return res.json({ success: true, data: summary });
  } catch (error) {
    return handleError(res, error);
  }
};

export const signCostSharingAgreement = async (req, res) => {
  try {
    const existing = await getAgreementById(req.params.agreementId);
    await assertManagerAgreementScope(req, existing);

    if (!isManager(req.user)) {
      const student = await resolveOwnedStudent(req);
      if (!student || student.student_id !== existing.student_id) {
        return res.status(403).json({
          success: false,
          code: "FORBIDDEN",
          message: "You can only sign your own cost-sharing agreement",
        });
      }
    }

    const agreement = await signAgreement(req.params.agreementId, req.user.uid);
    return res.json({ success: true, data: agreement });
  } catch (error) {
    return handleError(res, error);
  }
};

export const updateCostSharingClearance = async (req, res) => {
  try {
    if (!isManager(req.user)) {
      return res.status(403).json({
        success: false,
        code: "FORBIDDEN",
        message: "Only authorized Registrar, Admin, or Finance Officer roles may update clearance status",
      });
    }

    const existing = await getAgreementById(req.params.agreementId);
    await assertManagerAgreementScope(req, existing);
    const agreement = await updateClearance(
      req.params.agreementId,
      {
        clearance_status: req.body?.clearance_status,
        remarks: req.body?.remarks,
      },
      req.user.uid
    );
    return res.json({ success: true, data: agreement });
  } catch (error) {
    return handleError(res, error);
  }
};

export const getCostSharingEligibility = async (req, res) => {
  try {
    const { studentId } = req.params;
    const { academic_year, semester } = req.query || {};

    if (!academic_year || !semester) {
      return res.status(400).json({
        success: false,
        code: "MISSING_PERIOD",
        message: "academic_year and semester query parameters are required",
      });
    }

    if (isManager(req.user)) {
      await assertManagerStudentScope(req, studentId);
    } else {
      const student = await resolveOwnedStudent(req);
      if (!student || student.student_id !== studentId) {
        return res.status(403).json({
          success: false,
          code: "FORBIDDEN",
          message: "You do not have permission to check another student's eligibility",
        });
      }
    }

    const result = await checkCostSharingClearance(studentId, academic_year, semester);
    return res.json({ success: true, data: result });
  } catch (error) {
    return handleError(res, error);
  }
};
