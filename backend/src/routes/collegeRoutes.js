import express from "express";
import { z } from "zod";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { requireRoles, requireCollegeScope } from "../middleware/scopeMiddleware.js";
import { validateBody } from "../middleware/validate.js";
import { getColleges, createCollege, updateCollege, toggleCollegeStatus, deleteCollege } from "../controllers/collegeController.js";

const router = express.Router();

const createCollegeSchema = z.object({
  college_id: z.string().trim().min(2).max(20),
  college_code: z.string().trim().min(2).max(20).optional(),
  college_name: z.string().trim().min(3).max(150),
  dean_faculty_id: z.string().trim().nullable().optional(),
});

const updateCollegeSchema = z.object({
  college_code: z.string().trim().min(2).max(20).optional(),
  college_name: z.string().trim().min(3).max(150).optional(),
  dean_faculty_id: z.string().trim().nullable().optional(),
});

const statusSchema = z.object({
  is_active: z.boolean().optional(),
});

// List: Admin & Central Registrar see all; College Registrar sees own college only
router.get("/", authMiddleware, requireCollegeScope, getColleges);
router.post("/", authMiddleware, requireRoles("Admin"), validateBody(createCollegeSchema), createCollege);
router.put("/:id", authMiddleware, requireRoles("Admin"), validateBody(updateCollegeSchema), updateCollege);
router.patch("/:id/status", authMiddleware, requireRoles("Admin"), validateBody(statusSchema), toggleCollegeStatus);
router.delete("/:id", authMiddleware, requireRoles("Admin"), deleteCollege);

export default router;
