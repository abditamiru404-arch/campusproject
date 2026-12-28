import express from "express";
import { authMiddleware, adminMiddleware } from "../middleware/authMiddleware.js";
import {
  createEvent,
  getEventsByCourse,
  updateEvent,
  deleteEvent,
} from "../controllers/eventControllers.js";

const router = express.Router();

// CREATE event (admin only)
router.post("/", authMiddleware, adminMiddleware, createEvent);

// READ events by course
router.get("/course/", authMiddleware, getEventsByCourse);

// UPDATE event (admin only)
router.put("/:id", authMiddleware, adminMiddleware, updateEvent);

// DELETE event (admin only)
router.delete("/:id", authMiddleware, adminMiddleware, deleteEvent);

export default router;
