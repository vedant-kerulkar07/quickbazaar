
import {
    getShopByOwner,
    getShopBusinessHours,
    saveShopBusinessHours
} from "../models/ownerShopModel.js";

// ======================================
// ERROR HELPER
// ======================================
const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// ======================================
// CONSTANTS
// ======================================
const allowedDays = [
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
    "sunday"
];

// ======================================
// VALIDATE ID
// ======================================
const validateId = (value) => {
    const id = Number(value);

    if (!Number.isInteger(id) || id <= 0) {
        throw createError("Invalid shop ID.");
    }

    return id;
};

// ======================================
// VALIDATE TIME
// ======================================
const isValidTime = (time) => {
    return typeof time === "string" &&
        /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(time);
};

// ======================================
// TIME TO SECONDS
// ======================================
const timeToSeconds = (time) => {
    const [hours, minutes, seconds = 0] =
        time.split(":").map(Number);

    return (hours * 3600) + (minutes * 60) + seconds;
};

// ======================================
// VERIFY SHOP OWNERSHIP
// ======================================
const verifyShopOwnership = async (shopId, ownerId) => {
    const shop = await getShopByOwner(shopId, ownerId);

    if (!shop) {
        throw createError("Shop not found or access denied.", 404);
    }

    return shop;
};

// ======================================
// VALIDATE BUSINESS HOURS
// ======================================
const validateBusinessHours = (hours) => {
    if (!Array.isArray(hours) || hours.length !== 7) {
        throw createError(
            "Business hours must contain exactly seven days."
        );
    }

    const submittedDays = new Set();

    const validatedHours = hours.map((item) => {
        if (!item || typeof item !== "object" || Array.isArray(item)) {
            throw createError("Invalid business hours data.");
        }

        const {
            day_of_week,
            is_closed,
            opening_time,
            closing_time
        } = item;

        if (!allowedDays.includes(day_of_week)) {
            throw createError("Invalid day of week.");
        }

        if (submittedDays.has(day_of_week)) {
            throw createError("Duplicate day of week found.");
        }

        submittedDays.add(day_of_week);

        if (typeof is_closed !== "boolean") {
            throw createError(
                "is_closed must be true or false."
            );
        }

        if (is_closed) {
            return {
                day_of_week,
                is_closed: true,
                opening_time: null,
                closing_time: null
            };
        }

        if (
            !isValidTime(opening_time) ||
            !isValidTime(closing_time)
        ) {
            throw createError(
                `Invalid opening or closing time for ${day_of_week}.`
            );
        }

        if (
            timeToSeconds(closing_time) <=
            timeToSeconds(opening_time)
        ) {
            throw createError(
                `Closing time must be later than opening time for ${day_of_week}.`
            );
        }

        return {
            day_of_week,
            is_closed: false,
            opening_time,
            closing_time
        };
    });

    if (submittedDays.size !== 7) {
        throw createError(
            "Please provide business hours for all seven days."
        );
    }

    return validatedHours;
};

// ======================================
// GET MY SHOP BUSINESS HOURS
// ======================================
export const getMyBusinessHoursService = async (
    shopId,
    ownerId
) => {
    shopId = validateId(shopId);
    ownerId = validateId(ownerId);

    await verifyShopOwnership(shopId, ownerId);

    return await getShopBusinessHours(shopId, ownerId);
};

// ======================================
// SAVE MY SHOP BUSINESS HOURS
// ======================================
export const saveMyBusinessHoursService = async (
    shopId,
    ownerId,
    hours
) => {
    shopId = validateId(shopId);
    ownerId = validateId(ownerId);

    await verifyShopOwnership(shopId, ownerId);

    const validatedHours = validateBusinessHours(hours);

    return await saveShopBusinessHours(
        shopId,
        ownerId,
        validatedHours
    );
};
