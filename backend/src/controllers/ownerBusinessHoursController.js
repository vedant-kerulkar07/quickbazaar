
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

    return res.status(error.statusCode || 500).json({
        success: false,
        message: error.message || "Internal server error."
    });
};

// ======================================
// GET MY SHOP BUSINESS HOURS
// ======================================
export const getMyShopBusinessHours = async (req, res) => {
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
// SAVE MY SHOP BUSINESS HOURS
// ======================================
export const saveMyShopBusinessHours = async (req, res) => {
    try {
        const { id: shopId } = req.params;
        const { hours } = req.body;

        await saveMyBusinessHoursService(
            shopId,
            req.user.user_id,
            hours
        );

        return res.status(200).json({
            success: true,
            message: "Shop business hours saved successfully."
        });
    } catch (error) {
        return handleError(res, error);
    }
};
