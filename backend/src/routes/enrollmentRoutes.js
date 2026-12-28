import express from "express";
import { z } from "zod";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { requireRoles } from "../middleware/scopeMiddleware.js";
import { validateBody } from "../middleware/validate.js";
import { getMyEnrollments, enrollInSection, dropEnrollment, getStudentTranscript } from "../controllers/enrollmentController.js";

const router = express.Router();

const enrollSchema = z.object({
  section_id: z.coerce.number().int().positive("Valid section_id is required"),
  student_id: z.string().trim().optional(),
});

router.get("/my", authMiddleware, requireRoles("Student", "Admin"), getMyEnrollments);
router.get("/transcript", authMiddleware, requireRoles("Student", "Admin"), getStudentTranscript);
router.post("/", authMiddleware, requireRoles("Student", "Admin"), validateBody(enrollSchema), enrollInSection);
router.delete("/:id", authMiddleware, requireRoles("Student", "Admin"), dropEnrollment);

export default router;
