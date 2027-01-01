import express from "express";
import { z } from "zod";
import { enterMarks, updateMarks, bulkEnterMarks,
  getSubjectsBySemester,
  getComponentsBySubject,
  getExamsBySemesterYear,
  getStudentsByExam,
} from "../controllers/marksController.js";
import {
  getSectionWorkspace,
  saveSectionAssessmentMarks,
} from "../controllers/teacherWorkspaceController.js";
import { authMiddleware, adminMiddleware, adminOrFacultyMiddleware } from "../middleware/authMiddleware.js";
import { requireRoles, verifyTeacherSectionAccess } from "../middleware/scopeMiddleware.js";
import { validateBody } from "../middleware/validate.js";
import { CourseSection, Faculty, Semester, Subject } from "../model/index.js";

const sectionGuard = verifyTeacherSectionAccess({ CourseSection, Semester, Subject, Faculty });

const sectionMarksSchema = z.object({
  assessment_id: z.coerce.number().int().positive(),
  entries: z.array(z.object({
    enrollment_id: z.coerce.number().int().positive(),
    score: z.coerce.number().min(0),
    remarks: z.string().max(255).optional(),
  })).min(1),
});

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
router.post("/bulk-enter-marks", authMiddleware, adminMiddleware, bulkEnterMarks);
router.put("/update-marks", authMiddleware, adminOrFacultyMiddleware, updateMarks);

router.get(
  "/section/:sectionId",
  authMiddleware,
  requireRoles("Admin", "Faculty"),
  sectionGuard,
  getSectionWorkspace
);
router.post(
  "/section/:sectionId/bulk",
  authMiddleware,
  requireRoles("Admin", "Faculty"),
  sectionGuard,
  validateBody(sectionMarksSchema),
  saveSectionAssessmentMarks
);

export default router;
