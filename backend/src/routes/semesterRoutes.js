import express from "express";
import { z } from "zod";
import { authMiddleware, adminMiddleware } from "../middleware/authMiddleware.js";
import { requireRoles } from "../middleware/scopeMiddleware.js";
import { validateBody } from "../middleware/validate.js";
import { getSemesters, createSemester, updateSemester, activateSemester, closeSemester } from "../controllers/semesterController.js";

const router = express.Router();
const semesterManager = requireRoles("Admin", "Registrar");

const createSemesterSchema = z.object({
  academic_year: z.string().trim().min(4, "Academic year is required (e.g. 2026-2027)"),
  term: z.enum(["Fall", "Spring", "Summer"]),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format"),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format"),
  add_drop_deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format"),
  is_active: z.boolean().optional(),
});

const updateSemesterSchema = z.object({
  academic_year: z.string().trim().min(4).optional(),
  term: z.enum(["Fall", "Spring", "Summer"]).optional(),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format").optional(),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format").optional(),
  add_drop_deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format").optional(),
});

router.get("/", authMiddleware, getSemesters);
router.post("/", authMiddleware, adminMiddleware, validateBody(createSemesterSchema), createSemester);
router.put("/:id", authMiddleware, adminMiddleware, validateBody(updateSemesterSchema), updateSemester);
router.patch("/:id/activate", authMiddleware, semesterManager, activateSemester);
router.patch("/:id/close", authMiddleware, semesterManager, closeSemester);

export default router;
