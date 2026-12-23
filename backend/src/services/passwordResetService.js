
import crypto from "crypto";
import bcrypt from "bcrypt";
import validator from "validator";

import {
    findActiveUserByEmail,
    createPasswordResetToken,
    resetPasswordWithToken
} from "../models/user.model.js";

// ======================================
// CREATE SERVICE ERROR
// ======================================
const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// ======================================
// GENERIC FORGOT PASSWORD MESSAGE
// ======================================
const genericMessage =
    "If an active account exists with this email, a reset link will be sent.";

// ======================================
// FORGOT PASSWORD SERVICE
// ======================================
export const forgotPasswordService = async (data) => {
    const { email } = data || {};

    if (!email || typeof email !== "string") {
        throw createError("Email is required");
    }

    const normalizedEmail = email.trim().toLowerCase();

    if (!validator.isEmail(normalizedEmail)) {
        throw createError("Please enter a valid email address");
    }

    const user = await findActiveUserByEmail(normalizedEmail);

    if (!user) {
        return {
            message: genericMessage
        };
    }

    const resetToken = crypto.randomBytes(32).toString("hex");

    const tokenHash = crypto
        .createHash("sha256")
        .update(resetToken)
        .digest("hex");

    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    await createPasswordResetToken(
        user.id,
        tokenHash,
        expiresAt
    );

    const response = {
        message: genericMessage
    };

    if (process.env.NODE_ENV === "development") {
        response.resetToken = resetToken;
    }

    return response;
};

// ======================================
// RESET PASSWORD SERVICE
// ======================================
export const resetPasswordService = async (data) => {
    const {
        token,
        newPassword,
        confirmPassword
    } = data || {};

    if (!token || !newPassword || !confirmPassword) {
        throw createError(
            "Token, new password and confirm password are required"
        );
    }

    if (
        typeof token !== "string" ||
        typeof newPassword !== "string" ||
        typeof confirmPassword !== "string"
    ) {
        throw createError("Invalid input data");
    }

    if (newPassword !== confirmPassword) {
        throw createError("Passwords do not match");
    }

    if (newPassword.length < 8) {
        throw createError(
            "Password must be at least 8 characters long"
        );
    }

    const tokenHash = crypto
        .createHash("sha256")
        .update(token)
        .digest("hex");

    const newPasswordHash = await bcrypt.hash(
        newPassword,
        10
    );

    const passwordReset = await resetPasswordWithToken(
        tokenHash,
        newPasswordHash
    );

    if (!passwordReset) {
        throw createError(
            "Invalid or expired reset token",
            400
        );
    }

    return {
        message: "Password reset successfully. Please login again."
    };
};
