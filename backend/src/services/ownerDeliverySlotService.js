
import {
    getShopByOwner,
    getShopDeliverySlots,
    getShopDeliverySlotById,
    createShopDeliverySlot,
    updateShopDeliverySlot,
    updateShopDeliverySlotStatus,
    deleteShopDeliverySlot
} from "../models/ownerShopModel.js";

// ======================================
// ERROR HELPER
// ======================================
const createError = (message, statusCode = 400, code = null) => {
    const error = new Error(message);
    error.statusCode = statusCode;

    if (code) {
        error.code = code;
    }

    return error;
};

// ======================================
// VALIDATE ID
// ======================================
const validateId = (value, fieldName = "ID") => {
    const id = Number(value);

    if (!Number.isInteger(id) || id <= 0) {
        throw createError(`Invalid ${fieldName}.`);
    }

    return id;
};

// ======================================
// VALIDATE DATE
// ======================================
const isValidDate = (date) => {
    if (typeof date !== "string") return false;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return false;
    }

    const parsedDate = new Date(`${date}T00:00:00.000Z`);

    return !Number.isNaN(parsedDate.getTime()) &&
        parsedDate.toISOString().slice(0, 10) === date;
};

// ======================================
// VALIDATE TIME
// ======================================
const isValidTime = (time) => {
    return typeof time === "string" &&
        /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(time);
};

// ======================================
// TIME TO MINUTES
// ======================================
const timeToMinutes = (time) => {
    const [hours, minutes] = time.split(":").map(Number);

    return (hours * 60) + minutes;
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
// VALIDATE DELIVERY SLOT DATA
// ======================================
const validateSlotData = (data, checkPastDate = true) => {
    const {
        slot_date,
        start_time,
        end_time,
        max_orders
    } = data;

    if (!isValidDate(slot_date)) {
        throw createError("Please provide a valid slot date (YYYY-MM-DD).");
    }

    if (checkPastDate) {
        const today = new Date().toISOString().slice(0, 10);

        if (slot_date < today) {
            throw createError("Slot date cannot be in the past.");
        }
    }

    if (!isValidTime(start_time) || !isValidTime(end_time)) {
        throw createError("Please provide valid slot start and end times.");
    }

    if (timeToMinutes(end_time) <= timeToMinutes(start_time)) {
        throw createError("End time must be later than start time.");
    }

    const capacity = Number(max_orders);

    if (
        !Number.isInteger(capacity) ||
        capacity < 1 ||
        capacity > 1000
    ) {
        throw createError("Maximum orders must be between 1 and 1000.");
    }

    return {
        slot_date,
        start_time,
        end_time,
        max_orders: capacity
    };
};

// ======================================
// GET MY SHOP DELIVERY SLOTS
// ======================================
export const getMyDeliverySlotsService = async (
    shopId,
    ownerId,
    date = null
) => {
    shopId = validateId(shopId, "shop ID");
    ownerId = validateId(ownerId, "owner ID");

    await verifyShopOwnership(shopId, ownerId);

    if (date && !isValidDate(date)) {
        throw createError("Please provide a valid date (YYYY-MM-DD).");
    }

    return await getShopDeliverySlots(
        shopId,
        ownerId,
        date || null
    );
};

// ======================================
// CREATE DELIVERY SLOT
// ======================================
export const createMyDeliverySlotService = async (
    shopId,
    ownerId,
    data
) => {
    shopId = validateId(shopId, "shop ID");
    ownerId = validateId(ownerId, "owner ID");

    await verifyShopOwnership(shopId, ownerId);

    const slotData = validateSlotData(data);

    return await createShopDeliverySlot(
        shopId,
        ownerId,
        slotData
    );
};

// ======================================
// UPDATE DELIVERY SLOT
// ======================================
export const updateMyDeliverySlotService = async (
    shopId,
    slotId,
    ownerId,
    data
) => {
    shopId = validateId(shopId, "shop ID");
    slotId = validateId(slotId, "slot ID");
    ownerId = validateId(ownerId, "owner ID");

    await verifyShopOwnership(shopId, ownerId);

    const existingSlot = await getShopDeliverySlotById(
        slotId,
        shopId,
        ownerId
    );

    if (!existingSlot) {
        throw createError("Delivery slot not found.", 404);
    }

    const slotData = validateSlotData(data);

    return await updateShopDeliverySlot(
        slotId,
        shopId,
        ownerId,
        slotData
    );
};

// ======================================
// CHANGE DELIVERY SLOT STATUS
// ======================================
export const changeMyDeliverySlotStatusService = async (
    shopId,
    slotId,
    ownerId,
    status
) => {
    shopId = validateId(shopId, "shop ID");
    slotId = validateId(slotId, "slot ID");
    ownerId = validateId(ownerId, "owner ID");

    await verifyShopOwnership(shopId, ownerId);

    const existingSlot = await getShopDeliverySlotById(
        slotId,
        shopId,
        ownerId
    );

    if (!existingSlot) {
        throw createError("Delivery slot not found.", 404);
    }

    if (!["active", "inactive"].includes(status)) {
        throw createError("Status must be active or inactive.");
    }

    return await updateShopDeliverySlotStatus(
        slotId,
        shopId,
        ownerId,
        status
    );
};

// ======================================
// DELETE DELIVERY SLOT
// ======================================
export const deleteMyDeliverySlotService = async (
    shopId,
    slotId,
    ownerId
) => {
    shopId = validateId(shopId, "shop ID");
    slotId = validateId(slotId, "slot ID");
    ownerId = validateId(ownerId, "owner ID");

    await verifyShopOwnership(shopId, ownerId);

    const existingSlot = await getShopDeliverySlotById(
        slotId,
        shopId,
        ownerId
    );

    if (!existingSlot) {
        throw createError("Delivery slot not found.", 404);
    }

    const result = await deleteShopDeliverySlot(
        slotId,
        shopId,
        ownerId
    );

    if (!result || result.affectedRows === 0) {
        throw createError(
            "Cannot delete a delivery slot that has bookings.",
            409
        );
    }

    return result;
};
