import express from "express";
import { enterMarks , updateMarks , bulkEnterMarks ,
     getSubjectsBySemester,
  getComponentsBySubject,
  getExamsBySemesterYear,
  getStudentsByExam,
  getSectionMarks,
  saveSectionMarksBulk,
} from "../controllers/marksController.js";
import { authMiddleware ,adminMiddleware, adminOrFacultyMiddleware} from "../middleware/authMiddleware.js";
import { requireRoles } from "../middleware/scopeMiddleware.js";

const router = express.Router();
router.get(
  "/subjects/:semester",
  authMiddleware,
  getSubjectsBySemester
);

// Fetch components based on subject
router.get(
  "/components/:subject_id",
  authMiddleware,
  getComponentsBySubject
);

// Fetch exams based on semester + academic year
router.get(
  "/exams",
  authMiddleware,
  getExamsBySemesterYear
);

// Fetch students based on exam (semester derived from exam)
router.get(
  "/students-by-exam/:exam_id",
  authMiddleware,
  getStudentsByExam
);


router.post("/enter-marks", authMiddleware, adminOrFacultyMiddleware, enterMarks);
router.post("/bulk-enter-marks", authMiddleware, adminOrFacultyMiddleware, bulkEnterMarks);
router.put("/update-marks", authMiddleware, adminOrFacultyMiddleware, updateMarks);

router.get("/section/:sectionId", authMiddleware, requireRoles("Admin", "Faculty"), getSectionMarks);
router.post("/section/:sectionId/bulk", authMiddleware, requireRoles("Admin", "Faculty"), saveSectionMarksBulk);

export default router;
