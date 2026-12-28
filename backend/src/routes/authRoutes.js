// src/routes/authRoutes.js
import express from "express";
import { getMe, login, logout, register } from "../controllers/authControllers.js";
import { authMiddleware } from "../middleware/authMiddleware.js";
import {loginLimiter} from "../middleware/rateLimiter.js"

const router = express.Router();

// Public routes
router.post("/login", loginLimiter , login);
router.post("/register", register);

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
