//student routes
import express from "express";
import {
  createStudent,
  getAllStudents,
  getStudentById,
  updateStudentById,
  deleteStudentById,
  activeInactiveFaculty,
  getMyStudentOverview,
  updateMyStudentProfile,
  getMyCourseAudit,
} from "../controllers/studentController.js";
import { authMiddleware, adminMiddleware } from "../middleware/authMiddleware.js";
import { requireStudentSelf } from "../middleware/scopeMiddleware.js";

const router = express.Router();

// Student self-service endpoints (must be registered before /:id)
router.get("/me/overview", authMiddleware, requireStudentSelf, getMyStudentOverview);
router.get("/me/course-audit", authMiddleware, requireStudentSelf, getMyCourseAudit);
router.patch("/me/profile", authMiddleware, requireStudentSelf, updateMyStudentProfile);

// Create a new student (admins only)
router.post("/", authMiddleware, adminMiddleware, createStudent);

// Get all students (authenticated users)
router.get("/", authMiddleware, adminMiddleware, getAllStudents);

// Get a student by ID (authenticated users)
router.get("/:id", authMiddleware, adminMiddleware, getStudentById);

// Update a student by ID (admins only)
router.put("/:id", authMiddleware, adminMiddleware, updateStudentById);

// Delete a student by ID (admins only)
router.delete("/:id", authMiddleware, adminMiddleware, deleteStudentById);
//to active and inactive the student
router.put("/active-inactive/:user_id",authMiddleware,adminMiddleware,activeInactiveFaculty);
export default router;

