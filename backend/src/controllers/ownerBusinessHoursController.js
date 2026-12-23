import {
    getMyBusinessHoursService,
    saveMyBusinessHoursService
} from "../services/ownerBusinessHoursService.js";

// ======================================
// HANDLE ERRORS
// ======================================
const handleError = (res, error) => {
    if (error.message === "SHOP_NOT_FOUND") {
        return res.status(404).json({
            success: false,
            message: "Shop not found."
        });
    }

    if (error.statusCode) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message
        });
    }

    console.error("Shop business hours request error:", error);
    return res.status(500).json({
        success: false,
        message: "Unable to complete the business hours request."
    });
};

// ======================================
// GET MY SHOP BUSINESS HOURS
// ======================================
export const getMyBusinessHours = async (req, res) => {
    try {
        const { id: shopId } = req.params;

        const hours = await getMyBusinessHoursService(
            shopId,
            req.user.user_id
        );

        return res.status(200).json({
            success: true,
            data: hours
        });

    } catch (error) {
        return handleError(res, error);
    }
};

// ======================================
// UPDATE MY SHOP BUSINESS HOURS
// ======================================
export const updateMyBusinessHours = async (req, res) => {
    try {
        const { id: shopId } = req.params;
        const { hours } = req.body;

        const updatedHours = await saveMyBusinessHoursService(
            shopId,
            req.user.user_id,
            hours
        );

        return res.status(200).json({
            success: true,
            message: "Shop business hours saved successfully.",
            data: updatedHours
        });

    } catch (error) {
        return handleError(res, error);
    }
};