
import {
    updateDeliveryBoyLocationService
} from "../services/deliveryBoyLocationService.js";
import {
    updateDeliveryBoyAvailabilityService
} from "../services/deliveryBoyService.js";

// ======================================
// UPDATE DELIVERY BOY LOCATION
// ======================================
export const updateDeliveryBoyLocation = async (req, res) => {
    try {
        const result = await updateDeliveryBoyLocationService({
            deliveryBoyId: req.user.user_id,
            latitude: req.body.latitude,
            longitude: req.body.longitude
        });

        return res.status(200).json({
            success: true,
            message: result.message,
            data: result
        });

    } catch (error) {
        console.error(
            "Update delivery boy location error:",
            error
        );

        // ======================================
        // VALIDATION ERRORS
        // ======================================
        const validationErrors = [
            "INVALID_DELIVERY_BOY_ID",
            "INVALID_LATITUDE",
            "INVALID_LONGITUDE"
        ];

        if (validationErrors.includes(error.message)) {
            return res.status(400).json({
                success: false,
                message: error.message
            });
        }

        // ======================================
        // DELIVERY BOY PROFILE NOT FOUND
        // ======================================
        if (
            error.message === "DELIVERY_BOY_PROFILE_NOT_FOUND"
        ) {
            return res.status(404).json({
                success: false,
                message: "Delivery boy profile not found"
            });
        }

        // ======================================
        // DELIVERY BOY NOT ACTIVE
        // ======================================
        if (
            error.message === "DELIVERY_BOY_NOT_ACTIVE"
        ) {
            return res.status(403).json({
                success: false,
                message: "Your delivery boy account is not active"
            });
        }

        // ======================================
        // SERVER ERROR
        // ======================================
        return res.status(500).json({
            success: false,
            message: "Failed to update delivery boy location"
        });
    }
};

export const updateMyDeliveryAvailability = async (req, res) => {
    try {
        await updateDeliveryBoyAvailabilityService(
            req.user.user_id,
            req.body.is_available
        );

        return res.status(200).json({
            success: true,
            message: "Availability updated successfully",
            data: {
                is_available: req.body.is_available ? 1 : 0
            }
        });
    } catch (error) {
        return res.status(error.statusCode || 400).json({
            success: false,
            message: error.message || "Unable to update availability"
        });
    }
};
