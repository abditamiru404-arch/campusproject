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
import { authMiddleware, adminOrFacultyMiddleware } from "../middleware/authMiddleware.js";
import { validateBody } from "../middleware/validate.js";
const router = express.Router();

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

router.post("/", authMiddleware, markAttendance);
router.post("/section", authMiddleware, adminOrFacultyMiddleware, validateBody(sectionAttendanceSchema), markSectionAttendance);
router.get("/dataforupdate/:class_id/:subject_id/:lecture_no/:date", authMiddleware, getAttendance);
router.get("/students/:class_id", authMiddleware, getStudentByClass);
router.get("/subjects/:class_id/:date", authMiddleware, getSubjectsByFacultyAndClass);
router.get("/lectures/:class_id/:subject_id/:date", authMiddleware, getLecturesBySubjectAndDate);
router.get("/classes", authMiddleware, getClasses);
router.get("/student",authMiddleware,getStudentAttendance)
router.put("/update", authMiddleware, updateAttendance);
router.delete("/:id", authMiddleware, deleteAttendance);
export default router;