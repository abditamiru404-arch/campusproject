import express from "express";
import {
    sendNotification,
    getUserNotifications,
    fetchAllUsersForNotification,
    getAllClasses,
    getMySentNotifications,
    deleteNotification,
    updateNotification,
    getNotificationById
} from "../controllers/notificationController.js";

import { authMiddleware, adminOrFacultyMiddleware } from "../middleware/authMiddleware.js";
import { featureGuard } from "../middleware/featureFlagMiddleware.js";

const router = express.Router();
const notificationManager = adminOrFacultyMiddleware;

// Only administrators and faculty can manage notifications or recipient directories.
router.post("/send", authMiddleware, notificationManager, featureGuard("send_notifications"), sendNotification);

// Keep static inbox routes ahead of /:id so Express does not treat "my" as an id.
router.get("/my", authMiddleware, getUserNotifications);
router.get("/users-for-notification", authMiddleware, notificationManager, fetchAllUsersForNotification);
router.get("/classes", authMiddleware, notificationManager, getAllClasses);
router.get("/my-notifications", authMiddleware, notificationManager, getMySentNotifications);
router.put("/:id", authMiddleware, notificationManager, updateNotification);
router.delete("/:id", authMiddleware, notificationManager, deleteNotification);
router.get("/:id", authMiddleware, notificationManager, getNotificationById);


export default router;
