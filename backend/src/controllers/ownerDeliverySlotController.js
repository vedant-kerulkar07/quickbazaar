
import {
    getMyDeliverySlotsService,
    createMyDeliverySlotService,
    updateMyDeliverySlotService,
    changeMyDeliverySlotStatusService,
    deleteMyDeliverySlotService
} from "../services/ownerDeliverySlotService.js";

// ======================================
// HANDLE ERRORS
// ======================================
const handleError = (res, error) => {
    const errorCode = error.code || error.message;

    const conflictErrors = [
        "SLOT_TIME_OVERLAP",
        "SLOT_HAS_BOOKINGS",
        "CAPACITY_BELOW_BOOKINGS",
        "ER_DUP_ENTRY"
    ];

    const notFoundErrors = [
        "SHOP_NOT_FOUND",
        "SLOT_NOT_FOUND"
    ];

    if (conflictErrors.includes(errorCode)) {
        return res.status(409).json({
            success: false,
            message:
                errorCode === "SLOT_TIME_OVERLAP"
                    ? "This delivery slot overlaps with another slot."
                    : errorCode === "SLOT_HAS_BOOKINGS"
                        ? "Cannot modify a delivery slot that has bookings."
                        : errorCode === "CAPACITY_BELOW_BOOKINGS"
                            ? "Maximum orders cannot be less than existing bookings."
                            : "A duplicate delivery slot already exists."
        });
    }

    if (notFoundErrors.includes(errorCode)) {
        return res.status(404).json({
            success: false,
            message: "Shop or delivery slot not found."
        });
    }

    if (error.statusCode) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message
        });
    }

    console.error("Shop delivery slot request error:", error);
    return res.status(500).json({
        success: false,
        message: "Unable to complete the delivery slot request."
    });
};

// ======================================
// GET MY DELIVERY SLOTS
// ======================================
export const getMyDeliverySlots = async (req, res) => {
    try {
        const { id: shopId } = req.params;
        const { date } = req.query;

        const slots = await getMyDeliverySlotsService(
            shopId,
            req.user.user_id,
            date || null
        );

        return res.status(200).json({
            success: true,
            data: slots
        });
    } catch (error) {
        return handleError(res, error);
    }
};

// ======================================
// CREATE DELIVERY SLOT
// ======================================
export const createMyDeliverySlot = async (req, res) => {
    try {
        const { id: shopId } = req.params;

        const result = await createMyDeliverySlotService(
            shopId,
            req.user.user_id,
            req.body
        );

        return res.status(201).json({
            success: true,
            message: "Delivery slot created successfully.",
            data: result
        });
    } catch (error) {
        return handleError(res, error);
    }
};

// ======================================
// UPDATE DELIVERY SLOT
// ======================================
export const updateMyDeliverySlot = async (req, res) => {
    try {
        const { id: shopId, slotId } = req.params;

        await updateMyDeliverySlotService(
            shopId,
            slotId,
            req.user.user_id,
            req.body
        );

        return res.status(200).json({
            success: true,
            message: "Delivery slot updated successfully."
        });
    } catch (error) {
        return handleError(res, error);
    }
};

// ======================================
// CHANGE DELIVERY SLOT STATUS
// ======================================
export const changeMyDeliverySlotStatus = async (req, res) => {
    try {
        const { id: shopId, slotId } = req.params;
        const { status } = req.body;

        await changeMyDeliverySlotStatusService(
            shopId,
            slotId,
            req.user.user_id,
            status
        );

        return res.status(200).json({
            success: true,
            message: "Delivery slot status updated successfully."
        });
    } catch (error) {
        return handleError(res, error);
    }
};

// ======================================
// DELETE DELIVERY SLOT
// ======================================
export const deleteMyDeliverySlot = async (req, res) => {
    try {
        const { id: shopId, slotId } = req.params;

        await deleteMyDeliverySlotService(
            shopId,
            slotId,
            req.user.user_id
        );

        return res.status(200).json({
            success: true,
            message: "Delivery slot deleted successfully."
        });
    } catch (error) {
        return handleError(res, error);
    }
};
