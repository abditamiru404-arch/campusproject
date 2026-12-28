import express from "express";
import { z } from "zod";
import { authMiddleware, adminMiddleware } from "../middleware/authMiddleware.js";
import { requireCollegeScope } from "../middleware/scopeMiddleware.js";
import { validateBody } from "../middleware/validate.js";
import { getDepartments, createDepartment, updateDepartment, toggleDepartmentStatus, deleteDepartment } from "../controllers/departmentController.js";

const router = express.Router();

const createDepartmentSchema = z.object({
  department_id: z.string().trim().min(2, "Department ID is required"),
  department_code: z.string().trim().min(2).optional(),
  department_name: z.string().trim().min(2, "Department name is required"),
  college_id: z.string().trim().nullable().optional(),
  head_faculty_id: z.string().trim().nullable().optional(),
});

const updateDepartmentSchema = z.object({
  department_code: z.string().trim().min(2).optional(),
  department_name: z.string().trim().min(2).optional(),
  college_id: z.string().trim().nullable().optional(),
  head_faculty_id: z.string().trim().nullable().optional(),
});

const statusSchema = z.object({
  is_active: z.boolean().optional(),
});

// List: Admin & Central Registrar see all; College Registrar sees own college only
router.get("/", authMiddleware, requireCollegeScope, getDepartments);
router.post("/", authMiddleware, adminMiddleware, validateBody(createDepartmentSchema), createDepartment);
router.put("/:id", authMiddleware, adminMiddleware, validateBody(updateDepartmentSchema), updateDepartment);
router.patch("/:id/status", authMiddleware, adminMiddleware, validateBody(statusSchema), toggleDepartmentStatus);
router.delete("/:id", authMiddleware, adminMiddleware, deleteDepartment);

export default router;
