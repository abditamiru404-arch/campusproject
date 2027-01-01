import "dotenv/config";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import compression from "compression";
import morgan from "morgan";

import { sequelize } from "./src/config/db.js";
import "./src/model/index.js";

import authRoutes from "./src/routes/authRoutes.js";
import studentRoutes from "./src/routes/studentRoutes.js";
import facultyRoutes from "./src/routes/facultyRoutes.js";
import timetableRoutes from "./src/routes/timetableRoutes.js";
import classRoutes from "./src/routes/classRoutes.js";
import notificationRoutes from "./src/routes/notificationRoutes.js";
import profilePictureRoutes from "./src/routes/profilePictureRoutes.js";
import dashboardRoutes from "./src/routes/dashboardRoutes.js";
import subjectRoutes from "./src/routes/subjectRoutes.js";
import studentReportRoutes from "./src/routes/studentReportRoutes.js";
import feeStatusRoutes from "./src/routes/feeStatusRoutes.js";
import sessionPlanningRoutes from "./src/routes/sessionPlanningRoutes.js";
import attendanceRoutes from "./src/routes/attendanceRoutes.js";
import eventsRoutes from "./src/routes/eventsRoutes.js";
import subjectComponentRoutes from "./src/routes/subjectComponentRoutes.js";
import examRoutes from "./src/routes/examRoutes.js";
import marksRoutes from "./src/routes/marksRoutes.js";
import examTimetableRoutes from "./src/routes/examTimetableRoutes.js";
import resultRoutes from "./src/routes/resultRoutes.js";
import feedbackRoutes from "./src/routes/feedbackRoutes.js";
import backlogRoutes from "./src/routes/backlogRoutes.js";
import studentResultRoutes from "./src/routes/studentResultRoutes.js";
import learningMaterialRoutes from "./src/routes/learningMaterialRoutes.js";
import hallTicketRoutes from "./src/routes/hallticketRoutes.js";
import rankingRoutes from "./src/routes/rankingRoutes.js";
import printFeeRoutes from "./src/routes/printFeeRoutes.js";
import passwordResetRoutes from "./src/routes/passwordResetRoutes.js";
import featureFlagRoutes from "./src/routes/featureFlagRoutes.js";
import semesterRoutes from "./src/routes/semesterRoutes.js";
import sectionRoutes from "./src/routes/sectionRoutes.js";
import enrollmentRoutes from "./src/routes/enrollmentRoutes.js";
import departmentRoutes from "./src/routes/departmentRoutes.js";
import collegeRoutes from "./src/routes/collegeRoutes.js";
import registrarRoutes from "./src/routes/registrarRoutes.js";
import adminGovernanceRoutes from "./src/routes/adminGovernanceRoutes.js";
import departmentHeadRoutes from "./src/routes/departmentHeadRoutes.js";
import teacherWorkspaceRoutes from "./src/routes/teacherWorkspaceRoutes.js";
import costSharingRoutes from "./src/routes/costSharingRoutes.js";

import { responseTimeLogger } from "./src/middleware/responseTimeLogger.js";
import { requestContext } from "./src/middleware/requestContext.js";
import {
  errorResponseSanitizer,
  notFoundHandler,
  errorHandler,
} from "./src/middleware/errorResponses.js";
import { apiLimiter } from "./src/middleware/rateLimiter.js";
import { authMiddleware } from "./src/middleware/authMiddleware.js";

const app = express();
const PORT = process.env.PORT || 5000;
const isProduction = process.env.NODE_ENV === "production";

// Fail fast on a missing or placeholder JWT secret. Signing tokens with a
// predictable secret is a complete authentication bypass, so this must be a
// loud startup error rather than a silent misconfiguration.
(() => {
  const secret = process.env.JWT_SECRET;
  const placeholders = new Set([
    "your_jwt_secret_key",
    "changeme",
    "secret",
    "test",
    "",
  ]);
  if (!secret || placeholders.has(secret.trim().toLowerCase())) {
    console.error(
      "JWT_SECRET is not set or is still the example placeholder. Set a strong, random secret before starting the server."
    );
    if (isProduction) process.exit(1);
  }
})();

// Build CORS origin allowlist from environment with safe local defaults
const defaultOrigins = ["http://localhost:5173", "http://127.0.0.1:5173"];
if (process.env.SERVER_IP) {
  defaultOrigins.push(`http://${process.env.SERVER_IP}:5173`);
}
const envOrigins = (process.env.CLIENT_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const allowedOrigins = new Set([...defaultOrigins, ...envOrigins]);

// Correlation id first, so every log line and error body — including failures
// raised by CORS, the body parser or the rate limiter — can be traced.
app.use(requestContext);

// Core security & utility middleware
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);
app.use(compression());
app.use(morgan(isProduction ? "combined" : "dev"));
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow non-browser requests (curl, server-to-server) and allowlisted origins
      if (!origin || allowedOrigins.has(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`CORS policy blocked origin: ${origin}`));
    },
    credentials: true,
    exposedHeaders: ["X-Request-Id"],
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  })
);

app.use(express.json());
app.use(cookieParser());
app.use(responseTimeLogger);

// Safe JSON error bodies for every route, old or new (see
// src/middleware/errorResponses.js — technical detail is logged, never returned).
app.use(errorResponseSanitizer);
// Never expose the whole uploads tree: learning materials are authorised by
// /api/learning-materials/:id/download. Profile images are the only static
// files, and even those require an authenticated session.
app.use("/uploads/profiles", authMiddleware, express.static("uploads/profiles"));

// Verify database connection on startup (skip noisy connection attempt during isolated unit tests)
if (process.env.NODE_ENV !== "test") {
  try {
    await sequelize.authenticate();
    console.log("Database connected successfully!");
  } catch (error) {
    console.error("Database connection failed:", error);
  }
}

// Health check & root endpoints
app.get("/", (req, res) => {
  res.send("Haramaya University SIS Backend is running");
});

app.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    status: "ok",
    timestamp: new Date().toISOString(),
  });
});

// Rate limiting & API routes
app.use("/api", apiLimiter);
app.use("/api/auth", authRoutes);
app.use("/api/students", studentRoutes);
app.use("/api/faculties", facultyRoutes);
app.use("/api/timetables", timetableRoutes);
app.use("/api/classes", classRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/profile", profilePictureRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/subjects", subjectRoutes);
app.use("/api/reports", studentReportRoutes);
app.use("/api/fee", feeStatusRoutes);
app.use("/api/session", sessionPlanningRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/event", eventsRoutes);
app.use("/api/components", subjectComponentRoutes);
app.use("/api/exams", examRoutes);
app.use("/api/marks", marksRoutes);
app.use("/api/exam-timetable", examTimetableRoutes);
app.use("/api/results", resultRoutes);
app.use("/api/feedback", feedbackRoutes);
app.use("/api/backlogs", backlogRoutes);
app.use("/api/student-results", studentResultRoutes);
app.use("/api/learning-materials", learningMaterialRoutes);
app.use("/api/hall-tickets", hallTicketRoutes);
app.use("/api/rankings", rankingRoutes);
app.use("/api/fee-receipts", printFeeRoutes);
app.use("/reset-password", apiLimiter, passwordResetRoutes);
app.use("/api/feature", featureFlagRoutes);
app.use("/api/semesters", semesterRoutes);
app.use("/api/sections", sectionRoutes);
app.use("/api/enrollments", enrollmentRoutes);
app.use("/api/departments", departmentRoutes);
app.use("/api/colleges", collegeRoutes);
app.use("/api/registrars", registrarRoutes);
app.use("/api/registrar", registrarRoutes);
app.use("/api/admin", adminGovernanceRoutes);
app.use("/api/department-head", departmentHeadRoutes);
app.use("/api/teacher", teacherWorkspaceRoutes);
app.use("/api/cost-sharing", costSharingRoutes);

// 404 + terminal error handler (centralised in src/middleware/errorResponses.js)
app.use(notFoundHandler);
app.use(errorHandler);

export default app;

if (process.env.NODE_ENV !== "test") {
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server is running on port ${PORT}`);
  });
}
