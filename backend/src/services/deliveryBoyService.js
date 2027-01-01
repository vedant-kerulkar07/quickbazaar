import crypto from "crypto";
import bcrypt from "bcrypt";
import validator from "validator";

import {
    createDeliveryBoyProfile,
    createDeliveryBoyAccount,
    getAllDeliveryBoys,
    getDeliveryBoyById,
    updateDeliveryBoyProfile,
    updateDeliveryBoyAvailability,
    updateDeliveryBoyAvailabilityOfflineIfNoActiveDelivery,
    updateDeliveryBoyAvailabilityWithLocation,
    getAllDeliveryBoyPerformance,
    getDeliveryBoyPerformanceById,
    findDeliveryBoyByContact,
    resendDeliveryBoyInvitation,
    getActiveDeliveryTracking,
} from "../models/deliveryBoyModel.js";

import {
    approveDeliveryBoyAccount
} from "../models/user.model.js";

import {
    sendDeliveryBoyInvitationEmailService
} from "./emailVerificationService.js";
import {
    normalizeDeliveryBoyLocation
} from "./deliveryBoyLocationService.js";

// ======================================
// SERVICE ERROR HELPER
// ======================================
const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// ======================================
// VALIDATION HELPERS
// ======================================
const isPositiveInteger = (value) => {
    return Number.isInteger(Number(value)) &&
        Number(value) > 0;
};

const allowedVehicleTypes = [
    "bicycle",
    "bike",
    "scooter",
    "other"
];

const allowedUserStatuses = [
    "active",
    "inactive",
    "blocked",
    "pending"
];

// ======================================
// VALIDATE PROFILE DATA
// ======================================
const validateProfileData = (data = {}, optional = false) => {
    const {
        vehicle_type,
        vehicle_number,
        driving_license_number,
        profile_image
    } = data;

    if (
        (!optional || vehicle_type) &&
        !allowedVehicleTypes.includes(vehicle_type)
    ) {
        throw createError("Invalid vehicle type.");
    }

    if (
        vehicle_number &&
        (typeof vehicle_number !== "string" ||
            vehicle_number.trim().length > 30)
    ) {
        throw createError("Vehicle number is invalid.");
    }

    if (
        driving_license_number &&
        (typeof driving_license_number !== "string" ||
            driving_license_number.trim().length > 50)
    ) {
        throw createError("Driving license number is invalid.");
    }

    if (
        profile_image &&
        (typeof profile_image !== "string" ||
            profile_image.length > 255)
    ) {
        throw createError("Profile image path is invalid.");
    }
};

// ======================================
// CREATE DELIVERY BOY ACCOUNT SERVICE
// ======================================
export const createDeliveryBoyAccountService = async (data) => {
    const {
        full_name,
        email,
        phone,
        vehicle_type,
        vehicle_number,
        driving_license_number
    } = data || {};

    if (!full_name || !email || !phone) {
        throw createError(
            "Full name, email and phone are required."
        );
    }

    if (
        typeof full_name !== "string" ||
        typeof email !== "string" ||
        typeof phone !== "string"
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

    const profileData = {
        vehicle_type: vehicle_type || "bike",
        vehicle_number: vehicle_number?.trim() || null,
        driving_license_number:
            driving_license_number?.trim() || null,
        profile_image: null
    };

    validateProfileData(profileData, true);

    const existingContact = await findDeliveryBoyByContact(
        normalizedEmail,
        normalizedPhone
    );

    if (existingContact) {
        throw createError(
            "Email or phone number already exists.",
            409
        );
    }

    // Generate an unusable initial password.
    const initialPassword = crypto.randomBytes(32).toString("hex");
    const passwordHash = await bcrypt.hash(initialPassword, 10);

    // Generate secure invitation token.
    const invitationToken = crypto.randomBytes(32).toString("hex");

    const tokenHash = crypto
        .createHash("sha256")
        .update(invitationToken)
        .digest("hex");

    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    // Create account, profile and token in one transaction.
    const deliveryBoy = await createDeliveryBoyAccount({
        full_name: normalizedName,
        email: normalizedEmail,
        phone: normalizedPhone,
        password_hash: passwordHash,
        token_hash: tokenHash,
        expires_at: expiresAt,
        profileData
    });

    // Send invitation email.
    try {
        await sendDeliveryBoyInvitationEmailService({
            userId: deliveryBoy.delivery_boy_id,
            fullName: normalizedName,
            email: normalizedEmail,
            token: invitationToken
        });
    } catch (error) {
        console.error(
            "Delivery Partner invitation email error:",
            error
        );

        throw createError(
            "Delivery Partner account was created, but the invitation email could not be sent. Please resend the invitation.",
            503
        );
    }

    return {
        ...deliveryBoy,
        message: "Delivery Partner account created. An invitation email has been sent."
    };
};

// ======================================
// APPROVE DELIVERY PARTNER ACCOUNT
// ADMIN
// ======================================
export const approveDeliveryBoyAccountService = async (
    deliveryBoyId
) => {
    if (!isPositiveInteger(deliveryBoyId)) {
        throw createError("Invalid Delivery Partner ID.");
    }

    try {
        const result = await approveDeliveryBoyAccount(
            Number(deliveryBoyId)
        );

        return {
            ...result,
            message: "Delivery Partner account approved successfully."
        };
    } catch (error) {
        if (
            error.message ===
            "DELIVERY_PARTNER_NOT_READY_FOR_APPROVAL"
        ) {
            throw createError(
                "This Delivery Partner has not completed email verification and password setup, or is not awaiting approval.",
                400
            );
        }

        if (
            error.message ===
            "DELIVERY_PARTNER_APPROVAL_FAILED"
        ) {
            throw createError(
                "Unable to approve Delivery Partner account.",
                500
            );
        }

        throw error;
    }
};

// ======================================
// RESEND DELIVERY PARTNER INVITATION
// ADMIN
// ======================================
export const resendDeliveryBoyInvitationService = async (
    deliveryBoyId
) => {
    if (!isPositiveInteger(deliveryBoyId)) {
        throw createError("Invalid Delivery Partner ID.");
    }

    const invitationToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto
        .createHash("sha256")
        .update(invitationToken)
        .digest("hex");
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    let user;
    try {
        user = await resendDeliveryBoyInvitation({
            deliveryBoyId: Number(deliveryBoyId),
            tokenHash,
            expiresAt
        });
    } catch (error) {
        if (error.message === "DELIVERY_BOY_NOT_FOUND") {
            throw createError("Delivery Partner not found.", 404);
        }

        if (error.message === "DELIVERY_PARTNER_NOT_ELIGIBLE_FOR_RESEND") {
            throw createError(
                "Invitation can only be resent for a pending, unverified account.",
                400
            );
        }

        if (error.message === "INVITATION_RESEND_COOLDOWN") {
            throw createError(
                "Please wait 60 seconds before resending the invitation.",
                429
            );
        }

        throw error;
    }

    try {
        await sendDeliveryBoyInvitationEmailService({
            userId: user.id,
            fullName: user.full_name,
            email: user.email,
            token: invitationToken
        });
    } catch (error) {
        console.error(
            "Resend Delivery Partner invitation email error:",
            error
        );
        throw createError(
            "A new invitation was created, but the email could not be sent. Please try again.",
            503
        );
    }

    return {
        delivery_boy_id: user.id,
        status: "pending",
        email_verified: 0,
        message: "A new invitation email has been sent."
    };
};

// ======================================
// CREATE DELIVERY BOY PROFILE SERVICE
// ======================================
export const createDeliveryBoyProfileService = async (
    deliveryBoyId,
    profileData
) => {
    if (!isPositiveInteger(deliveryBoyId)) {
        throw createError("Invalid delivery boy ID.");
    }

    validateProfileData(profileData);

    return await createDeliveryBoyProfile(
        deliveryBoyId,
        profileData
    );
};

// ======================================
// GET ALL DELIVERY BOYS SERVICE
// ======================================
export const getAllDeliveryBoysService = async (filters = {}) => {
    let {
        search = "",
        status = "",
        availability = "",
        page = 1,
        limit = 10
    } = filters;

    page = Number(page);
    limit = Number(limit);

    if (!Number.isInteger(page) || page < 1) {
        throw createError("Invalid page number.");
    }

    if (
        !Number.isInteger(limit) ||
        limit < 1 ||
        limit > 100
    ) {
        throw createError("Limit must be between 1 and 100.");
    }

    if (
        status &&
        !allowedUserStatuses.includes(status)
    ) {
        throw createError("Invalid delivery boy status.");
    }

    if (
        availability !== "" &&
        !["0", "1", 0, 1].includes(availability)
    ) {
        throw createError("Availability must be 0 or 1.");
    }

    return await getAllDeliveryBoys({
        search: search.trim(),
        status,
        availability,
        page,
        limit
    });
};

// ======================================
// GET DELIVERY BOY DETAILS SERVICE
// ======================================
export const getDeliveryBoyDetailsService = async (deliveryBoyId) => {
    if (!isPositiveInteger(deliveryBoyId)) {
        throw createError("Invalid delivery boy ID.");
    }

    const deliveryBoy = await getDeliveryBoyById(deliveryBoyId);

    if (!deliveryBoy) {
        throw createError("Delivery boy not found.", 404);
    }

    return deliveryBoy;
};

// ======================================
// UPDATE DELIVERY BOY PROFILE SERVICE
// ======================================
export const updateDeliveryBoyProfileService = async (
    deliveryBoyId,
    profileData
) => {
    if (!isPositiveInteger(deliveryBoyId)) {
        throw createError("Invalid delivery boy ID.");
    }

    validateProfileData(profileData);

    const deliveryBoy = await getDeliveryBoyById(deliveryBoyId);

    if (!deliveryBoy) {
        throw createError("Delivery boy not found.", 404);
    }

    if (!deliveryBoy.profile_id) {
        throw createError("Delivery boy profile not found.", 404);
    }

    const updated = await updateDeliveryBoyProfile(
        deliveryBoyId,
        profileData
    );

    if (!updated) {
        throw createError(
            "Unable to update delivery boy profile.",
            500
        );
    }

    return true;
};

// ======================================
// UPDATE DELIVERY BOY AVAILABILITY SERVICE
// ======================================
export const updateDeliveryBoyAvailabilityService = async (
    deliveryBoyId,
    isAvailable,
    location = null
) => {
    if (!isPositiveInteger(deliveryBoyId)) {
        throw createError("Invalid delivery boy ID.");
    }

    if (![true, false, 0, 1].includes(isAvailable)) {
        throw createError("Availability must be true or false.");
    }

    const deliveryBoy = await getDeliveryBoyById(deliveryBoyId);

    if (!deliveryBoy) {
        const error = createError("Delivery boy not found.", 404);
        error.code = "DELIVERY_BOY_PROFILE_NOT_FOUND";
        throw error;
    }

    if (!deliveryBoy.profile_id) {
        const error = createError("Delivery boy profile not found.", 404);
        error.code = "DELIVERY_BOY_PROFILE_NOT_FOUND";
        throw error;
    }

    if (deliveryBoy.status !== "active" || Number(deliveryBoy.email_verified) !== 1) {
        const error = createError(
            "Only active and email-verified Delivery Partners can change availability.",
            403
        );
        error.code = deliveryBoy.status !== "active"
            ? "DELIVERY_BOY_INACTIVE"
            : "DELIVERY_BOY_UNVERIFIED";
        throw error;
    }

    if (
        isAvailable &&
        location &&
        (location.latitude !== undefined || location.longitude !== undefined)
    ) {
        let normalizedLocation;
        try {
            normalizedLocation = normalizeDeliveryBoyLocation(location);
        } catch (error) {
            const gpsErrors = new Set([
                "INVALID_LATITUDE",
                "INVALID_LONGITUDE",
                "INVALID_GPS_ACCURACY",
                "INVALID_GPS_TIMESTAMP",
                "MISSING_GPS_TIMESTAMP",
                "STALE_GPS_TIMESTAMP",
                "FUTURE_GPS_TIMESTAMP"
            ]);
            if (gpsErrors.has(error.message)) {
                const gpsError = createError(
                    "A recent valid GPS location is required.",
                    400
                );
                gpsError.code = error.code || (
                    error.message === "STALE_GPS_TIMESTAMP"
                        ? "GPS_LOCATION_STALE"
                        : error.message === "FUTURE_GPS_TIMESTAMP"
                            ? "GPS_TIMESTAMP_FUTURE"
                            : error.message === "MISSING_GPS_TIMESTAMP"
                                ? "GPS_TIMESTAMP_MISSING"
                                : "GPS_INVALID_COORDINATES"
                );
                throw gpsError;
            }
            throw error;
        }

        try {
            return await updateDeliveryBoyAvailabilityWithLocation(
                Number(deliveryBoyId),
                normalizedLocation.latitude,
                normalizedLocation.longitude,
                normalizedLocation.locationTimestamp
            );
        } catch (error) {
            if (error.message === "OUT_OF_ORDER_GPS_TIMESTAMP") {
                const gpsError = createError(
                    "A recent valid GPS location is required.",
                    400
                );
                gpsError.code = "GPS_UPDATE_OUT_OF_ORDER";
                throw gpsError;
            }
            throw error;
        }
    }

    if (isAvailable) {
        let recentLocation = Boolean(
            deliveryBoy.current_latitude !== null &&
            deliveryBoy.current_longitude !== null &&
            Number.isFinite(Number(deliveryBoy.current_latitude)) &&
            Number(deliveryBoy.current_latitude) >= -90 &&
            Number(deliveryBoy.current_latitude) <= 90 &&
            Number.isFinite(Number(deliveryBoy.current_longitude)) &&
            Number(deliveryBoy.current_longitude) >= -180 &&
            Number(deliveryBoy.current_longitude) <= 180 &&
            deliveryBoy.location_updated_at &&
            new Date(deliveryBoy.location_updated_at).getTime() >=
                Date.now() - 2 * 60 * 1000 &&
            new Date(deliveryBoy.location_updated_at).getTime() <=
                Date.now() + 30 * 1000
        );

        if (!recentLocation) {
            const staleError = createError(
                "A recent valid GPS location is required before going online.",
                400
            );
            staleError.code = "GPS_LOCATION_STALE";
            throw staleError;
        }
    }

    if (!isAvailable) {
        try {
            return await updateDeliveryBoyAvailabilityOfflineIfNoActiveDelivery(
                Number(deliveryBoyId)
            );
        } catch (error) {
            if (error.message === "ACTIVE_DELIVERY_EXISTS") {
                const activeError = createError(
                    "You cannot go offline while you have an active delivery.",
                    409
                );
                activeError.code = "ACTIVE_DELIVERY_EXISTS";
                throw activeError;
            }
            if (error.message === "DELIVERY_BOY_PROFILE_NOT_FOUND") {
                throw createError("Delivery boy profile not found.", 404);
            }
            throw error;
        }
    }

    if (Number(deliveryBoy.is_available) === 1) {
        return true;
    }

    const updated = await updateDeliveryBoyAvailability(
        deliveryBoyId,
        1
    );

    if (!updated) {
        throw createError("Unable to update availability.", 500);
    }

    return true;
};

// ======================================
// GET ALL DELIVERY BOY PERFORMANCE
// ======================================
export const getAllDeliveryBoyPerformanceService = async () => {
    return await getAllDeliveryBoyPerformance();
};

// ======================================
// GET SINGLE DELIVERY BOY PERFORMANCE
// ======================================
export const getDeliveryBoyPerformanceByIdService = async (
    deliveryBoyId
) => {
    if (!isPositiveInteger(deliveryBoyId)) {
        throw createError("Invalid delivery boy ID.");
    }

    const performance = await getDeliveryBoyPerformanceById(
        Number(deliveryBoyId)
    );

    if (!performance) {
        throw createError("Delivery boy not found.", 404);
    }

    return performance;
};

export const getActiveDeliveryTrackingService = async () => {
    return await getActiveDeliveryTracking();
};