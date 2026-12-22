
import {
    updateMyShopAvailabilityService
} from "../services/ownerAvailabilityService.js";

// ======================================
// UPDATE SHOP AVAILABILITY
// ======================================
export const updateMyShopAvailability = async (req, res) => {
    try {
        const { id: shopId } = req.params;
        const ownerId = req.user.user_id;

        await updateMyShopAvailabilityService(
            shopId,
            ownerId,
            req.body
        );

        return res.status(200).json({
            success: true,
            message: "Shop availability updated successfully."
        });

    } catch (error) {
        console.error(
            "Update shop availability error:",
            error
        );

        return res.status(error.statusCode || 500).json({
            success: false,
            message:
                error.statusCode
                    ? error.message
                    : "Failed to update shop availability."
        });
    }
};
