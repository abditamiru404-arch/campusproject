import express from "express";
import {
  sendResetOTP,
  verifyOTPAndResetPassword
} from "../controllers/passwordResetController.js";
import { loginLimiter } from "../middleware/rateLimiter.js";

const router = express.Router();

// Both reset steps are protected by the strict login limiter: an unthrottled
// OTP endpoint would let an attacker brute-force a 6-digit code within its
// 10-minute validity window.
router.post("/send-otp", loginLimiter, sendResetOTP);

router.post("/verify-otp", loginLimiter, verifyOTPAndResetPassword);

export default router;
