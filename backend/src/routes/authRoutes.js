import express from "express";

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

// ==============================
// PUBLIC AUTH APIs
// ==============================

authRoutes.post("/register", registerUser);

authRoutes.post("/login", loginUser);

authRoutes.post("/logout", logoutUser);

authRoutes.post("/forgot-password", forgotPassword);

authRoutes.post("/reset-password", resetPassword);

// ==============================
// DELIVERY PARTNER REGISTRATION
// ==============================

// Verify invitation and create password
authRoutes.post(
    "/delivery-partner/setup-password",
    setupDeliveryBoyPassword
);
authRoutes.post(
    "/shop-owner/setup-password",
    setupShopOwnerPassword
);

// ==============================
// PUBLIC EMAIL VERIFICATION APIs
// ==============================

authRoutes.get(
    "/verify-email/:token",
    verifyEmail
);

authRoutes.post(
    "/resend-verification-public",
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
    sendVerificationEmail
);

authRoutes.post(
    "/resend-verification",
    protect,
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