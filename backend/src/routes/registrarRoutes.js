import express from "express";
import { z } from "zod";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { requireRoles } from "../middleware/scopeMiddleware.js";
import { validateBody } from "../middleware/validate.js";
import {
  getRegistrars,
  createRegistrar,
  getRegistrarOverview,
  updateStudentAcademicStatus,
  getRegistrarAcademicRecords,
  updateRegistrarEnrollmentStatus,
  getRegistrarStudents,
  createRegistrarStudent,
  updateRegistrarStudent,
  getRegistrarEnrollments,
  createRegistrarEnrollment,
  dropRegistrarEnrollment,
  getRegistrarSectionRoster,
  getRegistrarStudentSummary,
  updateRegistrar,
  toggleRegistrarStatus,
  toggleStudentStatus,
} from "../controllers/registrarController.js";

const router = express.Router();

const createRegistrarSchema = z
  .object({
    registrar_id: z.string().trim().min(3).max(30),
    username: z.string().trim().min(3),
    password: z.string().min(6),
    scope_type: z.enum(["CENTRAL", "COLLEGE"]),
    college_id: z.string().trim().nullable().optional(),
    full_name: z.string().trim().min(2).max(150),
    email: z.string().email(),
    phone: z.string().trim().nullable().optional(),
  })
  .refine(
    (data) => (data.scope_type === "CENTRAL" ? !data.college_id : Boolean(data.college_id)),
    { message: "COLLEGE registrars require college_id; CENTRAL registrars must leave college_id empty" }
  );

const createStudentSchema = z.object({
  student_id: z.string().trim().min(3, "Student ID is required"),
  name: z.string().trim().min(2, "Full name is required"),
  email: z.string().email("Valid email is required"),
  department_id: z.string().trim().min(2, "Department is required"),
  course_id: z.string().trim().min(2).optional(),
  password: z.string().min(6).optional(),
  gender: z.enum(["Male", "Female", "Other"]).optional(),
  dob: z.string().optional(),
  admission_year: z.coerce.number().int().min(2000).max(2040).optional(),
  year_of_study: z.enum(["FY", "SY", "TY", "LY"]).optional(),
  academic_status: z.enum(["Active", "Probation", "Graduated", "Withdrawn"]).optional(),
});

const updateStudentSchema = z.object({
  name: z.string().trim().min(2).optional(),
  email: z.string().email().optional(),
  department_id: z.string().trim().min(2).optional(),
  course_id: z.string().trim().min(2).optional(),
  gender: z.enum(["Male", "Female", "Other"]).optional(),
  year_of_study: z.enum(["FY", "SY", "TY", "LY"]).optional(),
  academic_status: z.enum(["Active", "Probation", "Graduated", "Withdrawn"]).optional(),
});

const updateStandingSchema = z.object({
  academic_status: z.enum(["Active", "Probation", "Graduated", "Withdrawn"]),
});

const createEnrollmentSchema = z.object({
  student_id: z.string().trim().min(2),
  section_id: z.coerce.number().int().positive(),
});

const updateEnrollmentSchema = z.object({
  status: z.enum(["Enrolled", "Dropped", "Completed", "Failed"]),
});

router.get("/", authMiddleware, requireRoles("Admin", "Registrar"), getRegistrars);
router.post("/", authMiddleware, requireRoles("Admin"), validateBody(createRegistrarSchema), createRegistrar);
router.get("/overview", authMiddleware, requireRoles("Admin", "Registrar"), getRegistrarOverview);
router.get("/academic-records", authMiddleware, requireRoles("Admin", "Registrar"), getRegistrarAcademicRecords);

// Scoped Student CRUD
router.get("/students", authMiddleware, requireRoles("Admin", "Registrar"), getRegistrarStudents);
router.post("/students", authMiddleware, requireRoles("Admin", "Registrar"), validateBody(createStudentSchema), createRegistrarStudent);
router.patch("/students/:id", authMiddleware, requireRoles("Admin", "Registrar"), validateBody(updateStudentSchema), updateRegistrarStudent);
router.patch("/students/:student_id/status", authMiddleware, requireRoles("Admin", "Registrar"), validateBody(updateStandingSchema), updateStudentAcademicStatus);
router.patch("/students/:student_id/account-status", authMiddleware, requireRoles("Admin", "Registrar"), toggleStudentStatus);
router.get("/students/:id/academic-summary", authMiddleware, requireRoles("Admin", "Registrar"), getRegistrarStudentSummary);

// Scoped Enrollment & Roster CRUD
router.get("/enrollments", authMiddleware, requireRoles("Admin", "Registrar"), getRegistrarEnrollments);
router.post("/enrollments", authMiddleware, requireRoles("Admin", "Registrar"), validateBody(createEnrollmentSchema), createRegistrarEnrollment);
router.patch("/enrollments/:id", authMiddleware, requireRoles("Admin", "Registrar"), validateBody(updateEnrollmentSchema), (req, res, next) => {
  req.params.enrollment_id = req.params.id;
  return updateRegistrarEnrollmentStatus(req, res, next);
});
router.patch("/enrollments/:enrollment_id/status", authMiddleware, requireRoles("Admin", "Registrar"), validateBody(updateEnrollmentSchema), updateRegistrarEnrollmentStatus);
router.delete("/enrollments/:id", authMiddleware, requireRoles("Admin", "Registrar"), dropRegistrarEnrollment);
router.get("/sections/:sectionId/roster", authMiddleware, requireRoles("Admin", "Registrar"), getRegistrarSectionRoster);

// Registrar account management (Admin only)
router.patch("/:registrar_id", authMiddleware, requireRoles("Admin"), updateRegistrar);
router.patch("/:registrar_id/status", authMiddleware, requireRoles("Admin"), toggleRegistrarStatus);

export default router;
