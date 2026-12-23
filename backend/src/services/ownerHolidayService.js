import {
    getShopByOwner,
    getShopHolidays,
    getShopHolidayById,
    createShopHoliday,
    updateShopHoliday,
    updateShopHolidayStatus,
    deleteShopHoliday
} from "../models/ownerShopModel.js";

// ======================================
// CREATE SERVICE ERROR
// ======================================
const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// ======================================
// VALIDATE ID
// ======================================
const validateId = (value, message = "Invalid ID.") => {
    const id = Number(value);

    if (!Number.isSafeInteger(id) || id <= 0) {
        throw createError(message);
    }

    return id;
};

// ======================================
// VALIDATE DATE FORMAT
// ======================================
const isValidDate = (date) => {
    if (typeof date !== "string") return false;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return false;
    }

    const parsed = new Date(`${date}T00:00:00.000Z`);

    return (
        !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === date
    );
};

// ======================================
// VALIDATE HOLIDAY DATA
// ======================================
const validateHolidayData = (data) => {
    const {
        start_date,
        end_date,
        reason = null
    } = data || {};

    if (
        !isValidDate(start_date) ||
        !isValidDate(end_date)
    ) {
        throw createError(
            "Valid start_date and end_date are required (YYYY-MM-DD)."
        );
    }

    if (end_date < start_date) {
        throw createError(
            "End date cannot be earlier than start date."
        );
    }

    if (
        reason !== null &&
        reason !== undefined &&
        typeof reason !== "string"
    ) {
        throw createError("Holiday reason must be text.");
    }

    const cleanReason = reason?.trim() || null;

    if (cleanReason && cleanReason.length > 255) {
        throw createError(
            "Holiday reason cannot exceed 255 characters."
        );
    }

    return {
        start_date,
        end_date,
        reason: cleanReason
    };
};

// ======================================
// VERIFY SHOP OWNERSHIP
// ======================================
const verifyShopOwnership = async (shopId, ownerId) => {
    const shop = await getShopByOwner(shopId, ownerId);

    if (!shop) {
        throw createError(
            "Shop not found or access denied.",
            404
        );
    }

    return shop;
};

// ======================================
// GET MY SHOP HOLIDAYS
// ======================================
export const getMyShopHolidaysService = async (
    shopId,
    ownerId
) => {
    const id = validateId(shopId, "Invalid shop ID.");

    await verifyShopOwnership(id, ownerId);

    return await getShopHolidays(id, ownerId);
};

// ======================================
// CREATE SHOP HOLIDAY
// ======================================
export const createMyShopHolidayService = async (
    shopId,
    ownerId,
    data
) => {
    const id = validateId(shopId, "Invalid shop ID.");

    await verifyShopOwnership(id, ownerId);

    const holidayData = validateHolidayData(data);

    const result = await createShopHoliday(
        id,
        ownerId,
        holidayData
    );

    if (!result || result.affectedRows === 0) {
        throw createError(
            "Shop not found or access denied.",
            404
        );
    }

    return {
        holiday_id: result.insertId
    };
};

// ======================================
// UPDATE SHOP HOLIDAY
// ======================================
export const updateMyShopHolidayService = async (
    shopId,
    holidayId,
    ownerId,
    data
) => {
    const id = validateId(shopId, "Invalid shop ID.");
    const holiday = validateId(holidayId, "Invalid holiday ID.");

    const existingHoliday = await getShopHolidayById(
        holiday,
        id,
        ownerId
    );

    if (!existingHoliday) {
        throw createError("Holiday not found.", 404);
    }

    const holidayData = validateHolidayData(data);

    await updateShopHoliday(
        holiday,
        id,
        ownerId,
        holidayData
    );

    return {
        message: "Shop holiday updated successfully."
    };
};

// ======================================
// CHANGE SHOP HOLIDAY STATUS
// ======================================
export const changeMyShopHolidayStatusService = async (
    shopId,
    holidayId,
    ownerId,
    isActive
) => {
    const id = validateId(shopId, "Invalid shop ID.");
    const holiday = validateId(holidayId, "Invalid holiday ID.");

    if (typeof isActive !== "boolean") {
        throw createError("is_active must be true or false.");
    }

    const existingHoliday = await getShopHolidayById(
        holiday,
        id,
        ownerId
    );

    if (!existingHoliday) {
        throw createError("Holiday not found.", 404);
    }

    await updateShopHolidayStatus(
        holiday,
        id,
        ownerId,
        isActive
    );

    return {
        message: `Shop holiday ${isActive ? "activated" : "deactivated"} successfully.`
    };
};

// ======================================
// DELETE SHOP HOLIDAY
// ======================================
export const deleteMyShopHolidayService = async (
    shopId,
    holidayId,
    ownerId
) => {
    const id = validateId(shopId, "Invalid shop ID.");
    const holiday = validateId(holidayId, "Invalid holiday ID.");

    const existingHoliday = await getShopHolidayById(
        holiday,
        id,
        ownerId
    );

    if (!existingHoliday) {
        throw createError("Holiday not found.", 404);
    }

    await deleteShopHoliday(
        holiday,
        id,
        ownerId
    );

    return {
        message: "Shop holiday deleted successfully."
    };
};