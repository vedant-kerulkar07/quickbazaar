
import validator from "validator";

import {
    findUserById,
    findUserByEmail,
    updateUserProfile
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
// GET MY PROFILE SERVICE
// ======================================
export const getMyProfileService = async (userId) => {
    const user = await findUserById(userId);

    if (!user) {
        throw createError("User not found", 404);
    }

    return user;
};

// ======================================
// UPDATE MY PROFILE SERVICE
// ======================================
export const updateMyProfileService = async (userId, data) => {
    if (!data || typeof data !== "object") {
        throw createError("Invalid input data");
    }

    const { full_name, email, phone } = data;

    // Validate required fields
    if (!full_name || !email || !phone) {
        throw createError(
            "Full name, email and phone number are required"
        );
    }

    // Validate input types
    if (
        typeof full_name !== "string" ||
        typeof email !== "string" ||
        typeof phone !== "string"
    ) {
        throw createError("Invalid input data");
    }

    // Normalize values
    const normalizedName = full_name.trim();
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedPhone = phone.trim();

    const currentUser = await findUserById(userId);
    if (!currentUser) {
        throw createError("User not found", 404);
    }

    if (
        currentUser.role === "customer" &&
        normalizedEmail !== currentUser.email.toLowerCase()
    ) {
        throw createError(
            "Email changes are not supported here. Contact support to update your email.",
            400
        );
    }

    // Validate name
    if (normalizedName.length < 3 || normalizedName.length > 100) {
        throw createError(
            "Full name must contain between 3 and 100 characters"
        );
    }

    // Validate email
    if (!validator.isEmail(normalizedEmail)) {
        throw createError("Please enter a valid email address");
    }

    // Validate phone
    if (
        normalizedPhone.length > 15 ||
        !validator.isMobilePhone(normalizedPhone, "any")
    ) {
        throw createError("Please enter a valid phone number");
    }

    // Check whether email belongs to another user
    const existingUser = await findUserByEmail(normalizedEmail);

    if (
        existingUser &&
        String(existingUser.user_id) !== String(userId)
    ) {
        throw createError("Email is already registered", 409);
    }

    // Update profile
    await updateUserProfile(
        userId,
        normalizedName,
        normalizedEmail,
        normalizedPhone
    );

    // Fetch updated profile
    const updatedUser = await findUserById(userId);

    if (!updatedUser) {
        throw createError("User not found", 404);
    }

    return updatedUser;
};
