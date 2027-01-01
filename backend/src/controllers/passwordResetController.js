import crypto from "crypto";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import { User, Role } from "../model/index.js";
import { Admin } from "../model/Admin.js";
import { Faculty } from "../model/Faculty.js";
import { Student } from "../model/Student.js";
import { Registrar } from "../model/Registrar.js";
import { sendEmail } from "../services/sendEmail.js";
import { getPasswordValidationError } from "../policies/passwordPolicy.js";
import {
  issueToken,
  lookupToken,
  recordFailedAttempt,
  consumeToken,
  MAX_OTP_ATTEMPTS,
} from "../services/resetTokenStore.js";

const RESET_TOKEN_COOKIE = "password_reset_token";
const resetCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/reset-password",
  maxAge: 10 * 60 * 1000,
};
const clearResetCookie = (res) => {
  res.clearCookie(RESET_TOKEN_COOKIE, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/reset-password",
  });
};

/** Resolve the canonical role_name for a user, regardless of stored casing. */
const resolveRoleName = async (user) => {
  if (!user) return null;
  if (!user.Role) {
    await user.reload({ include: [{ model: Role, attributes: ["role_name"] }] });
  }
  return user.Role?.role_name || null;
};

/** Look up the profile table + email column for a user based on its role. */
const resolveProfileEmail = async (user, roleName) => {
  const name = String(roleName || "").trim().toLowerCase();
  const byUserId = { where: { user_id: user.user_id } };
  if (name === "admin") {
    const profile = await Admin.findOne({ ...byUserId, attributes: ["email"] });
    return profile?.email || null;
  }
  if (name === "faculty" || name === "department_head") {
    const profile = await Faculty.findOne({ ...byUserId, attributes: ["email"] });
    return profile?.email || null;
  }
  if (name === "student") {
    const profile = await Student.findOne({ ...byUserId, attributes: ["email"] });
    return profile?.email || null;
  }
  if (
    name === "registrar" ||
    name === "central_registrar" ||
    name === "college_registrar"
  ) {
    const profile = await Registrar.findOne({ ...byUserId, attributes: ["email"] });
    return profile?.email || null;
  }
  return null;
};

export const sendResetOTP = async (req, res) => {
  try {
    const { username } = req.body;

    if (!username) {
      return res.status(400).json({ success: false, message: "Username is required" });
    }

    const user = await User.findOne({
      where: { username: String(username).trim() },
      include: [{ model: Role, attributes: ["role_name"] }],
    });

    // Never reveal whether a username exists: always answer the same way and
    // only actually send the email when the account and email are found.
    const generic = {
      success: true,
      message: "If an account with that username exists, a reset code has been sent to its registered email.",
    };

    if (!user) {
      return res.json(generic);
    }

    const roleName = await resolveRoleName(user);
    const email = await resolveProfileEmail(user, roleName);

    if (!email) {
      // Account exists but has no reachable email — answer the same generic
      // success so we do not confirm the account or leak its state.
      return res.json(generic);
    }

    // Cryptographically secure 6-digit OTP (unlike Math.random).
    const otp = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");

    try {
      await sendEmail(email, "Password Reset OTP", `Your OTP is: ${otp}`);
    } catch (sendErr) {
      console.error("Password reset email send failed:", sendErr);
      return res
        .status(503)
        .json({ success: false, message: "The reset email could not be sent. Please try again later." });
    }

    const otpHash = await bcrypt.hash(otp, 10);
    const token = jwt.sign(
      { uid: user.user_id, username: user.username, otpHash },
      process.env.JWT_SECRET,
      { expiresIn: "10m" }
    );

    issueToken(token, otpHash);

    // Keep the reset capability out of JSON and localStorage. The HttpOnly
    // cookie is scoped to this reset endpoint and expires with the OTP JWT.
    res.cookie(RESET_TOKEN_COOKIE, token, resetCookieOptions);
    return res.json(generic);
  } catch (error) {
    console.error("Send reset OTP error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Something went wrong while processing your request." });
  }
};

export const verifyOTPAndResetPassword = async (req, res) => {
  try {
    const { otp, newPassword } = req.body || {};
    // Browser clients use the HttpOnly cookie; body-token support remains for
    // non-browser API clients that already possess a reset capability.
    const token = req.body?.token || req.cookies?.[RESET_TOKEN_COOKIE];

    if (!token || !otp || typeof newPassword !== "string") {
      return res.status(400).json({
        success: false,
        message: "A reset token, OTP, and newPassword are required",
      });
    }
    const passwordError = getPasswordValidationError(newPassword);
    if (passwordError) {
      return res.status(400).json({ success: false, message: passwordError });
    }

    // Validate the JWT first; a malformed/expired token is not a "wrong OTP".
    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (err) {
      if (err.name === "TokenExpiredError") {
        return res.status(400).json({ success: false, message: "OTP expired" });
      }
      return res.status(400).json({ success: false, message: "Invalid or expired reset token" });
    }

    const { state, entry } = lookupToken(token);
    if (state !== "ok") {
      // Unknown, already-used, or expired token — treat as invalid without
      // distinguishing which, to avoid leaking token state.
      return res.status(400).json({ success: false, message: "Invalid or expired reset token" });
    }

    if (entry.attempts >= MAX_OTP_ATTEMPTS) {
      return res.status(429).json({
        success: false,
        message: "Too many attempts for this reset code. Please request a new one.",
      });
    }

    const isMatch = await bcrypt.compare(String(otp), entry.otpHash);
    if (!isMatch) {
      const updated = recordFailedAttempt(token);
      if (!updated) {
        // Reached the attempt cap on this failure — the token is now invalid.
        return res.status(429).json({
          success: false,
          message: "Too many attempts for this reset code. Please request a new one.",
        });
      }
      return res.status(400).json({ success: false, message: "Invalid OTP" });
    }

    // Single-use: consume the token immediately on a correct OTP.
    consumeToken(token);

    const user = await User.findOne({ where: { username: decoded.username } });
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    user.password = hashedPassword;
    await user.save();
    clearResetCookie(res);

    return res.json({ success: true, message: "Password updated successfully" });
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      return res.status(400).json({ success: false, message: "OTP expired" });
    }
    console.error("Verify OTP / reset password error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Something went wrong while processing your request." });
  }
};
