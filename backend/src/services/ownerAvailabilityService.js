
import {
    getShopByOwner,
    updateShopAvailability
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
// VALIDATE ID
// ======================================
const validateId = (value, fieldName) => {
    const id = Number(value);

    if (!Number.isInteger(id) || id <= 0) {
        throw createError(`Invalid ${fieldName}.`);
    }

    return id;
};

// ======================================
// UPDATE SHOP AVAILABILITY SERVICE
// ======================================
export const updateMyShopAvailabilityService = async (
    shopId,
    ownerId,
    data
) => {
    shopId = validateId(shopId, "shop ID");
    ownerId = validateId(ownerId, "owner ID");

    const {
        availability_mode,
        accepting_orders,
        temporary_closed_until,
        temporary_close_reason
    } = data;

    // 1. Verify shop ownership
    const shop = await getShopByOwner(shopId, ownerId);

    if (!shop) {
        throw createError(
            "Shop not found or access denied.",
            404
        );
    }

    // 2. Validate availability mode
    const allowedModes = [
        "automatic",
        "force_open",
        "force_closed"
    ];

    if (!allowedModes.includes(availability_mode)) {
        throw createError("Invalid availability mode.");
    }

    // 3. Validate accepting_orders
    if (
        typeof accepting_orders !== "boolean" &&
        accepting_orders !== 0 &&
        accepting_orders !== 1
    ) {
        throw createError(
            "accepting_orders must be true or false."
        );
    }

    // 4. Validate temporary closure reason
    if (
        temporary_close_reason !== undefined &&
        temporary_close_reason !== null &&
        typeof temporary_close_reason !== "string"
    ) {
        throw createError(
            "Temporary closure reason must be text."
        );
    }

    let temporaryClosedUntil = null;
    let temporaryCloseReason = null;

    // 5. Validate temporary closure date
    if (
        temporary_closed_until !== undefined &&
        temporary_closed_until !== null &&
        temporary_closed_until !== ""
    ) {
        if (typeof temporary_closed_until !== "string") {
            throw createError(
                "Invalid temporary closure date."
            );
        }

        const closureDate = new Date(temporary_closed_until);

        if (Number.isNaN(closureDate.getTime())) {
            throw createError(
                "Invalid temporary closure date."
            );
        }

        if (closureDate <= new Date()) {
            throw createError(
                "Temporary closure must end in the future."
            );
        }

        temporaryClosedUntil = closureDate;

        temporaryCloseReason =
            temporary_close_reason?.trim() || null;

        if (temporaryCloseReason?.length > 255) {
            throw createError(
                "Closure reason cannot exceed 255 characters."
            );
        }
    } else if (
        temporary_close_reason &&
        temporary_close_reason.trim()
    ) {
        throw createError(
            "Provide a closure end date when adding a reason."
        );
    }

    // 6. Update database
    const result = await updateShopAvailability(
        shopId,
        ownerId,
        {
            availability_mode,
            accepting_orders:
                accepting_orders === true ||
                accepting_orders === 1
                    ? 1
                    : 0,
            temporary_closed_until: temporaryClosedUntil,
            temporary_close_reason: temporaryCloseReason
        }
    );

    return result;
};
