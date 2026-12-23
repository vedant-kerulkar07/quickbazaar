import express from "express";
import { rateLimit } from "express-rate-limit";

import {
    registerUser,
    loginUser,
    logoutUser,
    changePassword,
    setupDeliveryBoyPassword,
    setupShopOwnerPassword
} from "../controllers/authController.js";

import {
    getMyProfile,
    updateMyProfile
} from "../controllers/profileController.js";

import {
    forgotPassword,
    resetPassword
} from "../controllers/passwordResetController.js";

import { protect } from "../middleware/authMiddleware.js";

import {
    resendVerificationEmail,
    resendVerificationEmailByEmail,
    sendVerificationEmail,
    verifyEmail
} from "../controllers/emailVerificationController.js";

const authRoutes = express.Router();
const loginLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false
});
const sensitiveAuthLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false
});
const verificationLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false
});

// ==============================
// PUBLIC AUTH APIs
// ==============================

authRoutes.post("/register", sensitiveAuthLimit, registerUser);

authRoutes.post("/login", loginLimit, loginUser);

authRoutes.post("/logout", logoutUser);

authRoutes.post("/forgot-password", sensitiveAuthLimit, forgotPassword);

authRoutes.post("/reset-password", sensitiveAuthLimit, resetPassword);

// ==============================
// DELIVERY PARTNER REGISTRATION
// ==============================

// Verify invitation and create password
authRoutes.post(
    "/delivery-partner/setup-password",
    sensitiveAuthLimit,
    setupDeliveryBoyPassword
);
authRoutes.post(
    "/shop-owner/setup-password",
    sensitiveAuthLimit,
    setupShopOwnerPassword
);

// ==============================
// PUBLIC EMAIL VERIFICATION APIs
// ==============================

authRoutes.get(
    "/verify-email/:token",
    verificationLimit,
    verifyEmail
);

authRoutes.post(
    "/resend-verification-public",
    sensitiveAuthLimit,
    resendVerificationEmailByEmail
);

// ==============================
// PROTECTED PROFILE APIs
// ==============================

authRoutes.get("/profile", protect, getMyProfile);

authRoutes.put("/profile", protect, updateMyProfile);

authRoutes.put("/change-password", protect, changePassword);

// ==============================
// PROTECTED EMAIL VERIFICATION APIs
// ==============================

authRoutes.post(
    "/send-verification",
    protect,
    sensitiveAuthLimit,
    sendVerificationEmail
);

authRoutes.post(
    "/resend-verification",
    protect,
    sensitiveAuthLimit,
    resendVerificationEmail
);

// ==============================
// PROTECTED TEST API
// ==============================

authRoutes.get("/protected", protect, (req, res) => {
    res.status(200).json({
        success: true,
        message: "You accessed a protected API successfully!",
        user: req.user
    });
});

export default authRoutes;