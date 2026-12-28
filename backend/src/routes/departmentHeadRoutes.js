import express from "express";
import { z } from "zod";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { requireRoles, requireDepartmentHeadScope } from "../middleware/scopeMiddleware.js";
import { validateBody } from "../middleware/validate.js";
import {
  getDepartmentOverview,
  getDepartmentCourses,
  createDepartmentCourse,
  updateDepartmentCourse,
  getDepartmentSections,
  createDepartmentSection,
  updateDepartmentSection,
  deleteDepartmentSection,
  getDepartmentDirectory,
  getDepartmentAcademicProgress,
} from "../controllers/departmentHeadController.js";

const router = express.Router();

const createCourseSchema = z.object({
  subject_id: z.string().trim().min(2).max(20),
  subject_name: z.string().trim().min(2).max(150),
  credit: z.coerce.number().int().min(1).max(10),
  semester: z.coerce.number().int().min(1).max(8).optional(),
  description: z.string().max(1000).optional(),
  prerequisite_subject_id: z.string().trim().max(20).optional().or(z.literal("")),
});

const updateCourseSchema = z.object({
  subject_name: z.string().trim().min(2).max(150).optional(),
  credit: z.coerce.number().int().min(1).max(10).optional(),
  semester: z.coerce.number().int().min(1).max(8).optional(),
  description: z.string().max(1000).optional(),
  prerequisite_subject_id: z.string().trim().max(20).optional().or(z.literal("")),
});

const createSectionSchema = z.object({
  section_code: z.string().trim().min(1).max(10),
  subject_id: z.string().trim().min(2).max(20),
  semester_id: z.coerce.number().int().positive(),
  faculty_id: z.string().trim().min(2),
  room: z.string().trim().max(50).optional().or(z.literal("")),
  schedule_summary: z.string().trim().max(100).optional().or(z.literal("")),
  capacity: z.coerce.number().int().min(1).max(300).default(50),
});

const updateSectionSchema = z.object({
  section_code: z.string().trim().min(1).max(10).optional(),
  faculty_id: z.string().trim().min(2).optional(),
  room: z.string().trim().max(50).optional().or(z.literal("")),
  schedule_summary: z.string().trim().max(100).optional().or(z.literal("")),
  capacity: z.coerce.number().int().min(1).max(300).optional(),
});

router.use(authMiddleware, requireRoles("Admin", "DepartmentHead"), requireDepartmentHeadScope);

router.get("/overview", getDepartmentOverview);
router.get("/courses", getDepartmentCourses);
router.post("/courses", validateBody(createCourseSchema), createDepartmentCourse);
router.patch("/courses/:subjectId", validateBody(updateCourseSchema), updateDepartmentCourse);

router.get("/sections", getDepartmentSections);
router.post("/sections", validateBody(createSectionSchema), createDepartmentSection);
router.patch("/sections/:sectionId", validateBody(updateSectionSchema), updateDepartmentSection);
router.delete("/sections/:sectionId", deleteDepartmentSection);

router.get("/directory", getDepartmentDirectory);
router.get("/academic-progress", getDepartmentAcademicProgress);

export default router;
