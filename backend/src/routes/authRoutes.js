// src/routes/authRoutes.js
import express from "express";
import { z } from "zod";
import { getMe, login, logout, register } from "../controllers/authControllers.js";
import { validateBody } from "../middleware/validate.js";
import { authMiddleware } from "../middleware/authMiddleware.js";
import {loginLimiter} from "../middleware/rateLimiter.js"

const registerSchema = z.object({
  username: z.string().trim().min(3),
  password: z.string().min(6),
  role_name: z.string().trim().min(1),
  name: z.string().trim().optional(),
  full_name: z.string().trim().optional(),
  email: z.string().email().optional(),
  phone: z.string().trim().optional(),
  dob: z.string().optional(),
  gender: z.enum(["Male", "Female", "Other"]).optional(),
  course_id: z.string().trim().optional(),
  department_id: z.string().trim().optional(),
  admission_year: z.coerce.number().int().min(2000).max(2040).optional(),
  year_of_study: z.enum(["FY", "SY", "TY", "LY"]).optional(),
});

const router = express.Router();

// Public routes
router.post("/login", loginLimiter , login);
router.post("/register", validateBody(registerSchema), register);

//logout route
router.post("/logout", authMiddleware, logout);

// Return current authenticated user
router.get("/me", authMiddleware, getMe);

// Example protected route (for testing middleware)
router.get("/verify", authMiddleware, (req, res) => {
  res.json({
    message: "Token verified successfully",
    user: req.user,
  });
});

export default router;
