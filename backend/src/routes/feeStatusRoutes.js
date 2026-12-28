import express from "express";
import {
  createFeeStructure,
  getFeeStructure,
  payFee,
  adminCheckFeeStatus,
  assignFeeToStudent,
  getAllStudents,
  updateFeeStructure
}
  from "../controllers/feeStatusController.js";
import {
  adminMiddleware,
  authMiddleware
}
  from "../middleware/authMiddleware.js";

const router = express.Router();
router.post(
  "/pay",
  authMiddleware,
  adminMiddleware,
  payFee
);

router.get(
  "/fee-structure",
  authMiddleware,
  adminMiddleware,
  getFeeStructure
);

router.post(
  "/fee-structure/create",
  authMiddleware,
  adminMiddleware,
  createFeeStructure
);

router.post(
  "/student-fee/assign",
  authMiddleware,
  adminMiddleware,
  assignFeeToStudent
);


router.get(
  "/check-fee-status",
  authMiddleware,
  adminMiddleware,
  adminCheckFeeStatus
);
router.get(
  "/students",
  authMiddleware,
  adminMiddleware,
  getAllStudents
);

router.put(
  "/fee-structure/update/:id",
  authMiddleware,
  adminMiddleware,
  updateFeeStructure
);
export default router;
