import express from "express";
import { z } from "zod";
import { markAttendance ,
    markSectionAttendance,
    getAttendance ,
    updateAttendance ,
     deleteAttendance,
      getStudentByClass,
       getSubjectsByFacultyAndClass , 
       getClasses,
       getLecturesBySubjectAndDate,
       getStudentAttendance

 } from "../controllers/attendanceController.js";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { requireRoles, requireStudentSelf } from "../middleware/scopeMiddleware.js";
import { validateBody } from "../middleware/validate.js";

const attendanceManager = requireRoles("Admin", "Faculty");
const router = express.Router();

const classIdSchema = z
  .union([z.string().trim().min(1), z.number().int().positive()])
  .transform(String);
const attendanceEntrySchema = z.object({
  student_id: z.string().trim().min(1),
  status: z.enum(["Present", "Absent", "Late", "Excused"]),
});
const attendanceDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format");

const markAttendanceSchema = z.object({
  class_id: classIdSchema,
  subject_id: z.string().trim().min(1),
  lecture_no: z.coerce.number().int().min(1),
  date: attendanceDateSchema,
  attendance: z.array(attendanceEntrySchema).min(1),
});

const updateAttendanceSchema = z.object({
  class_id: classIdSchema,
  subject_id: z.string().trim().min(1),
  lecture_no: z.coerce.number().int().min(1),
  date: attendanceDateSchema,
  students: z.array(attendanceEntrySchema).min(1),
});

const sectionAttendanceSchema = z.object({
  section_id: z.coerce.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format"),
  lecture_no: z.coerce.number().int().min(1).default(1),
  attendance: z
    .array(
      z.object({
        student_id: z.string().min(1),
        status: z.enum(["Present", "Absent", "Late", "Excused"]),
      })
    )
    .min(1),
});

router.post("/", authMiddleware, attendanceManager, validateBody(markAttendanceSchema), markAttendance);
router.post("/section", authMiddleware, attendanceManager, validateBody(sectionAttendanceSchema), markSectionAttendance);
router.get("/dataforupdate/:class_id/:subject_id/:lecture_no/:date", authMiddleware, attendanceManager, getAttendance);
router.get("/students/:class_id", authMiddleware, attendanceManager, getStudentByClass);
router.get("/subjects/:class_id/:date", authMiddleware, attendanceManager, getSubjectsByFacultyAndClass);
router.get("/lectures/:class_id/:subject_id/:date", authMiddleware, attendanceManager, getLecturesBySubjectAndDate);
router.get("/classes", authMiddleware, attendanceManager, getClasses);
router.get("/student", authMiddleware, requireStudentSelf, getStudentAttendance);
router.put("/update", authMiddleware, attendanceManager, validateBody(updateAttendanceSchema), updateAttendance);
router.delete("/:id", authMiddleware, attendanceManager, deleteAttendance);
export default router;