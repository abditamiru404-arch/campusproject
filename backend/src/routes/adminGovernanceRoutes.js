import express from "express";
import { z } from "zod";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { requireRoles } from "../middleware/scopeMiddleware.js";
import { validateBody } from "../middleware/validate.js";
import {
  getAdminGovernanceOverview,
  getAdminUsers,
  provisionUser,
  toggleUserStatus,
  updateUser,
  getAuditLogs,
} from "../controllers/adminGovernanceController.js";

const router = express.Router();

const provisionUserSchema = z.object({
  username: z.string().trim().min(3, "Username must be at least 3 characters"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  role_name: z.enum(["Admin", "Registrar", "Faculty"]),
  full_name: z.string().trim().min(2, "Full name is required"),
  email: z.string().email("Valid email is required"),
  phone: z.string().trim().optional().nullable(),
  scope_type: z.enum(["CENTRAL", "COLLEGE"]).optional(),
  college_id: z.string().trim().optional().nullable(),
  department_id: z.string().trim().optional().nullable(),
  course_id: z.string().trim().optional().nullable(),
});

const statusSchema = z.object({
  status: z.enum(["active", "inactive"]),
});

// Strict Admin-only governance routes
router.use(authMiddleware, requireRoles("Admin"));

router.get("/overview", getAdminGovernanceOverview);
router.get("/users", getAdminUsers);
router.post("/users", validateBody(provisionUserSchema), provisionUser);
router.patch("/users/:id", updateUser);
router.patch("/users/:id/status", validateBody(statusSchema), toggleUserStatus);
router.get("/audit-logs", getAuditLogs);

export default router;
