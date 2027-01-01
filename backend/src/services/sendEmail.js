import nodemailer from "nodemailer";
import dotenv from "dotenv";

dotenv.config();

export const sendEmail = async (to, subject, text) => {
  try {
    const isTest = process.env.NODE_ENV === "test";
    const isExplicitMock = process.env.EMAIL_MOCK === "true";

    if (isTest || isExplicitMock) {
      // Never log message bodies: password-reset emails contain the OTP.
      console.info("[Email Service] Mock delivery enabled; message content was not logged");
      return { messageId: "mock-email-id", mocked: true };
    }

    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
      const error = new Error("Email service is not configured");
      error.statusCode = 503;
      throw error;
    }

    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });

    await transporter.sendMail({
      from: process.env.EMAIL_USER,
      to,
      subject,
      text,
    });

    console.info("Email sent successfully");
    return { mocked: false };
  } catch (error) {
    console.error("Email sending failed:", error.message);
    throw error;
  }
};
