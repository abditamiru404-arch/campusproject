import express from "express";
import { z } from "zod";
import { authMiddleware, adminMiddleware, adminOrFacultyMiddleware } from "../middleware/authMiddleware.js";
import { validateBody } from "../middleware/validate.js";
import { getSections, createSection, getSectionRoster, updateSection, cancelSection } from "../controllers/sectionController.js";
import { CourseSection, Semester, Subject, Faculty } from "../model/index.js";
import { verifyTeacherSectionAccess } from "../middleware/scopeMiddleware.js";

const router = express.Router();

const createSectionSchema = z.object({
  section_code: z.string().trim().min(1, "Section code is required").max(10),
  subject_id: z.string().trim().min(1, "Subject is required"),
  semester_id: z.coerce.number().int().positive("Valid semester is required"),
  faculty_id: z.string().trim().min(1, "Faculty instructor is required"),
  room: z.string().trim().max(50).nullable().optional(),
  schedule_summary: z.string().trim().max(100).nullable().optional(),
  capacity: z.coerce.number().int().min(1).max(500).default(50),
});

const updateSectionSchema = z.object({
  section_code: z.string().trim().min(1).max(10).optional(),
  subject_id: z.string().trim().min(1).optional(),
  semester_id: z.coerce.number().int().positive().optional(),
  faculty_id: z.string().trim().min(1).optional(),
  room: z.string().trim().max(50).nullable().optional(),
  schedule_summary: z.string().trim().max(100).nullable().optional(),
  capacity: z.coerce.number().int().min(1).max(500).optional(),
});

// List: controller enforces faculty scoping via isFacultyUser; Admin/Central Registrar see all
router.get("/", authMiddleware, getSections);
router.post("/", authMiddleware, adminMiddleware, validateBody(createSectionSchema), verifyTeacherSectionAccess({ CourseSection, Semester, Subject, Faculty }), createSection);
router.put("/:id", authMiddleware, adminMiddleware, validateBody(updateSectionSchema), updateSection);
router.delete("/:id", authMiddleware, adminMiddleware, cancelSection);
router.get("/:id/roster", authMiddleware, adminOrFacultyMiddleware, verifyTeacherSectionAccess({ CourseSection, Semester, Subject, Faculty }), getSectionRoster);

export default router;
