import express from "express";
import { authMiddleware } from "../middleware/authMiddleware.js";
import {
  createCostSharingAgreement,
  listCostSharingAgreements,
  getCostSharingAgreement,
  updateCostSharingAgreement,
  getStudentCostSharingAgreements,
  getStudentCostSharingSummary,
  signCostSharingAgreement,
  updateCostSharingClearance,
  getCostSharingEligibility,
} from "../controllers/costSharingController.js";

const router = express.Router();

router.use(authMiddleware);

// Agreement management
router.post("/agreements", createCostSharingAgreement);
router.get("/agreements", listCostSharingAgreements);
router.get("/agreements/:agreementId", getCostSharingAgreement);
router.put("/agreements/:agreementId", updateCostSharingAgreement);

// Signing and clearance workflow
router.patch("/agreements/:agreementId/sign", signCostSharingAgreement);
router.patch("/agreements/:agreementId/clearance", updateCostSharingClearance);

// Student retrieval, summary, and semester registration eligibility
router.get("/students/:studentId/agreements", getStudentCostSharingAgreements);
router.get("/students/:studentId/summary", getStudentCostSharingSummary);
router.get("/students/:studentId/eligibility", getCostSharingEligibility);

export default router;
