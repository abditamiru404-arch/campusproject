import express from "express";
import {
  getStudentDateWiseReport,
  getClassWiseReport,
  getClassesForDatewiseReport,
  getSubjectsAndStudentForDatewiseReport,
  getOverallClassAttendancereport,
} from "../controllers/studentReportController.js";
import { adminOrFacultyMiddleware, authMiddleware } from "../middleware/authMiddleware.js";

const router = express.Router();
const reportManager = adminOrFacultyMiddleware;

router.get("/student/date-wise-report", authMiddleware, reportManager, getStudentDateWiseReport);
router.get("/student/class-wise-report", authMiddleware, reportManager, getClassWiseReport);
router.get(
  "/student/classes-for-datewise-report",
  authMiddleware,
  reportManager,
  getClassesForDatewiseReport,
);
router.get(
  "/student/subjects-and-students-for-datewise-report",
  authMiddleware,
  reportManager,
  getSubjectsAndStudentForDatewiseReport,
);
router.get(
  "/student/overall-class-wise",
  authMiddleware,
  reportManager,
  getOverallClassAttendancereport,
);

export default router;
