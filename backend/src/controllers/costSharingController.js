import { Student } from "../model/Student.js";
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

const MANAGER_ROLES = new Set([
  "Admin",
  "Registrar",
  "CentralRegistrar",
  "CollegeRegistrar",
  "FinanceOfficer",
  "Finance",
]);

function isManager(user) {
  return Boolean(user && MANAGER_ROLES.has(user.role));
}

async function resolveOwnedStudent(req) {
  if (req.user?.role !== "Student") return null;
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
    const agreement = await createAgreement(req.body, req.user.uid);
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
    const agreements = await listAgreements(req.query);
    return res.json({ success: true, count: agreements.length, data: agreements });
  } catch (error) {
    return handleError(res, error);
  }
};

export const getCostSharingAgreement = async (req, res) => {
  try {
    const agreement = await getAgreementById(req.params.agreementId);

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
    const agreement = await updateAgreement(req.params.agreementId, req.body, req.user.uid);
    return res.json({ success: true, data: agreement });
  } catch (error) {
    return handleError(res, error);
  }
};

export const getStudentCostSharingAgreements = async (req, res) => {
  try {
    const { studentId } = req.params;
    if (!isManager(req.user)) {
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
    if (!isManager(req.user)) {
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

    const agreement = await updateClearance(
      req.params.agreementId,
      {
        clearance_status: req.body.clearance_status,
        remarks: req.body.remarks,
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
    const { academic_year, semester } = req.query;

    if (!academic_year || !semester) {
      return res.status(400).json({
        success: false,
        code: "MISSING_PERIOD",
        message: "academic_year and semester query parameters are required",
      });
    }

    if (!isManager(req.user)) {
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
