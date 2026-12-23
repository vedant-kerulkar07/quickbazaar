import crypto from "crypto";
import bcrypt from "bcrypt";
import validator from "validator";
import generateToken from "../utils/generateToken.js";

import {
    findUserByEmail,
    createUser,
    findUserByIdWithPassword,
    updateUserPassword,
    setupDeliveryBoyPassword,
    setupShopOwnerPassword
} from "../models/user.model.js";

import {
    sendVerificationEmailService
} from "./emailVerificationService.js";

// ======================================
// SERVICE ERROR HELPER
// ======================================
const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// ======================================
// REGISTER CUSTOMER
// ======================================
export const registerUserService = async (data) => {
    const { full_name, email, phone, password } = data || {};

    if (!full_name || !email || !phone || !password) {
        throw createError(
            "Full name, email, phone and password are required."
        );
    }

    if (
        typeof full_name !== "string" ||
        typeof email !== "string" ||
        typeof phone !== "string" ||
        typeof password !== "string"
    ) {
        throw createError("Invalid input data.");
    }

    const normalizedName = full_name.trim();
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedPhone = phone.trim();

    if (normalizedName.length < 3 || normalizedName.length > 100) {
        throw createError(
            "Full name must contain 3 to 100 characters."
        );
    }

    if (!validator.isEmail(normalizedEmail)) {
        throw createError("Please enter a valid email address.");
    }

    if (!validator.isMobilePhone(normalizedPhone, "any")) {
        throw createError("Please enter a valid phone number.");
    }

    if (password.length < 8) {
        throw createError(
            "Password must be at least 8 characters long."
        );
    }

    const existingUser = await findUserByEmail(normalizedEmail);

    if (existingUser) {
        throw createError("Email is already registered.", 409);
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const userId = await createUser(
        normalizedName,
        normalizedEmail,
        normalizedPhone,
        passwordHash
    );

    try {
        await sendVerificationEmailService(userId);
    } catch (error) {
        console.error(
            "Registration verification email error:",
            error
        );

        throw createError(
            "Account created, but verification email could not be sent. Please request a new verification email.",
            503
        );
    }

    return {
        user_id: userId,
        full_name: normalizedName,
        email: normalizedEmail,
        phone: normalizedPhone,
        role: "customer",
        email_verified: false,
        message:
            "Registration successful. Please verify your email before logging in."
    };
};

// ======================================
// LOGIN USER
// ======================================
export const loginUserService = async (data) => {
    const { email, password } = data || {};

    if (!email || !password) {
        throw createError("Email and password are required.");
    }

    if (
        typeof email !== "string" ||
        typeof password !== "string"
    ) {
        throw createError("Invalid input data.");
    }

    const normalizedEmail = email.trim().toLowerCase();

    const user = await findUserByEmail(normalizedEmail);

    if (!user) {
        throw createError("Invalid email or password.", 401);
    }

    if (user.status !== "active") {
        throw createError("Your account is not active.", 403);
    }

    const isPasswordValid = await bcrypt.compare(
        password,
        user.password_hash
    );

    if (!isPasswordValid) {
        throw createError("Invalid email or password.", 401);
    }

    if (!user.email_verified) {
        throw createError(
            "Please verify your email address before logging in.",
            403
        );
    }

    const token = generateToken(user);

    return {
        token,
        user: {
            user_id: user.user_id,
            full_name: user.full_name,
            email: user.email,
            phone: user.phone,
            role: user.role
        }
    };
};

// ======================================
// DELIVERY PARTNER PASSWORD SETUP
// ======================================
export const setupDeliveryBoyPasswordService = async (
    token,
    password,
    confirmPassword
) => {
    if (
        !token ||
        typeof token !== "string" ||
        !/^[a-f0-9]{64}$/i.test(token)
    ) {
        throw createError(
            "Invalid or expired invitation link."
        );
    }

    if (
        typeof password !== "string" ||
        typeof confirmPassword !== "string" ||
        !password ||
        !confirmPassword
    ) {
        throw createError(
            "Password and confirm password are required."
        );
    }

    if (password.length < 8) {
        throw createError(
            "Password must be at least 8 characters long."
        );
    }

    if (password !== confirmPassword) {
        throw createError("Passwords do not match.");
    }

    const tokenHash = crypto
        .createHash("sha256")
        .update(token)
        .digest("hex");

    const passwordHash = await bcrypt.hash(password, 10);

    try {
        await setupDeliveryBoyPassword(
            tokenHash,
            passwordHash
        );
    } catch (error) {
        if (
            error.message === "INVALID_OR_EXPIRED_INVITATION" ||
            error.message === "INVALID_DELIVERY_PARTNER_ACCOUNT"
        ) {
            throw createError(
                "Invitation link is invalid, expired, or already used.",
                400
            );
        }

        throw error;
    }

    return {
        success: true,
        message:
            "Email verified and password created successfully. Your account is awaiting administrator approval."
    };
};

// ======================================
// SHOP OWNER PASSWORD SETUP
// ======================================
export const setupShopOwnerPasswordService = async (
    token,
    password,
    confirmPassword
) => {
    if (
        !token ||
        typeof token !== "string" ||
        !/^[a-f0-9]{64}$/i.test(token)
    ) {
        throw createError("Invalid or expired invitation link.");
    }
    if (
        typeof password !== "string" ||
        typeof confirmPassword !== "string" ||
        !password ||
        !confirmPassword
    ) {
        throw createError("Password and confirm password are required.");
    }
    if (password.length < 8) {
        throw createError("Password must be at least 8 characters long.");
    }
    if (password !== confirmPassword) {
        throw createError("Passwords do not match.");
    }

    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const passwordHash = await bcrypt.hash(password, 10);

    try {
        await setupShopOwnerPassword(tokenHash, passwordHash);
    } catch (error) {
        if (
            error.message === "INVALID_OR_EXPIRED_INVITATION" ||
            error.message === "INVALID_SHOP_OWNER_ACCOUNT"
        ) {
            throw createError(
                "Invitation link is invalid, expired, or already used.",
                400
            );
        }
        throw error;
    }

    return {
        success: true,
        message:
            "Email verified and password created successfully. Your account is awaiting administrator approval."
    };
};

// ======================================
// CHANGE PASSWORD
// ======================================
export const changePasswordService = async (
    userId,
    data
) => {
    const { currentPassword, newPassword } = data || {};

    if (!currentPassword || !newPassword) {
        throw createError(
            "Current password and new password are required."
        );
    }

    if (
        typeof currentPassword !== "string" ||
        typeof newPassword !== "string"
    ) {
        throw createError("Invalid input data.");
    }

    if (newPassword.length < 8) {
        throw createError(
            "New password must be at least 8 characters long."
        );
    }

    if (currentPassword === newPassword) {
        throw createError(
            "New password must be different from current password."
        );
    }

    const id = Number(userId);

    if (!Number.isInteger(id) || id < 1) {
        throw createError("Invalid user ID.");
    }

    const user = await findUserByIdWithPassword(id);

    if (!user) {
        throw createError("User not found.", 404);
    }

    if (user.status !== "active") {
        throw createError("Your account is not active.", 403);
    }

    const isPasswordValid = await bcrypt.compare(
        currentPassword,
        user.password_hash
    );

    if (!isPasswordValid) {
        throw createError(
            "Current password is incorrect.",
            401
        );
    }

    const newPasswordHash = await bcrypt.hash(
        newPassword,
        10
    );

    await updateUserPassword(id, newPasswordHash);

    return {
        message: "Password changed successfully. Please login again."
    };
};