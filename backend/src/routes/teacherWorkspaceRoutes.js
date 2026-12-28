import express from "express";
import { z } from "zod";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { requireRoles, verifyTeacherSectionAccess } from "../middleware/scopeMiddleware.js";
import { validateBody } from "../middleware/validate.js";
import { CourseSection, Semester, Subject, Faculty } from "../model/index.js";
import {
  getTeacherHierarchy,
  getSectionWorkspace,
  createSectionAssessment,
  updateSectionAssessment,
  deleteSectionAssessment,
  saveSectionAssessmentMarks,
  saveSectionAttendance,
} from "../controllers/teacherWorkspaceController.js";

const router = express.Router();
const sectionGuard = verifyTeacherSectionAccess({ CourseSection, Semester, Subject, Faculty });

const assessmentSchema = z.object({
  title: z.string().trim().min(2).max(100),
  max_score: z.coerce.number().positive(),
  weight_percentage: z.coerce.number().positive().max(100),
});

const updateAssessmentSchema = z.object({
  title: z.string().trim().min(2).max(100).optional(),
  max_score: z.coerce.number().positive().optional(),
  weight_percentage: z.coerce.number().positive().max(100).optional(),
});

const marksSchema = z.object({
  assessment_id: z.coerce.number().int().positive(),
  entries: z
    .array(
      z.object({
        enrollment_id: z.coerce.number().int().positive(),
        score: z.coerce.number().min(0),
        remarks: z.string().max(255).optional(),
      })
    )
    .min(1),
});

const attendanceSchema = z.object({
  session_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Valid YYYY-MM-DD date required"),
  entries: z
    .array(
      z.object({
        student_id: z.string().trim().min(1),
        status: z.enum(["Present", "Absent", "Late", "Excused"]),
      })
    )
    .min(1),
});

router.use(authMiddleware, requireRoles("Faculty"));

router.get("/hierarchy", getTeacherHierarchy);
router.get("/sections/:sectionId/workspace", sectionGuard, getSectionWorkspace);

router.post("/sections/:sectionId/assessments", sectionGuard, validateBody(assessmentSchema), createSectionAssessment);
router.patch("/sections/:sectionId/assessments/:assessmentId", sectionGuard, validateBody(updateAssessmentSchema), updateSectionAssessment);
router.delete("/sections/:sectionId/assessments/:assessmentId", sectionGuard, deleteSectionAssessment);

router.post("/sections/:sectionId/marks", sectionGuard, validateBody(marksSchema), saveSectionAssessmentMarks);
router.post("/sections/:sectionId/attendance", sectionGuard, validateBody(attendanceSchema), saveSectionAttendance);

export default router;
