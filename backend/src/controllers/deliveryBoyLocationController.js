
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
        console.info("[QuickBazaar GPS] location-update-request", {
            deliveryBoyId: req.user.user_id,
            latitude: req.body.latitude,
            longitude: req.body.longitude,
            accuracy: req.body.accuracy,
            timestamp: req.body.timestamp
        });
        const result = await updateDeliveryBoyLocationService({
            deliveryBoyId: req.user.user_id,
            latitude: req.body.latitude,
            longitude: req.body.longitude,
            accuracy: req.body.accuracy,
            timestamp: req.body.timestamp
        });
        console.info("[QuickBazaar GPS] location-update-persisted", {
            deliveryBoyId: result.delivery_boy_id,
            latitude: result.latitude,
            longitude: result.longitude,
            accuracy: result.accuracy,
            timestamp: result.timestamp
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
            "INVALID_LONGITUDE",
            "MISSING_GPS_ACCURACY",
            "INVALID_GPS_ACCURACY",
            "INVALID_GPS_TIMESTAMP",
            "MISSING_GPS_TIMESTAMP",
            "FUTURE_GPS_TIMESTAMP",
            "STALE_GPS_TIMESTAMP",
            "OUT_OF_ORDER_GPS_TIMESTAMP",
            "GPS_ACCURACY_TOO_POOR"
        ];

        if (validationErrors.includes(error.message)) {
            let code = error.code;
            if (!code) {
                code = {
                    INVALID_DELIVERY_BOY_ID: "INVALID_DELIVERY_BOY_ID",
                    INVALID_LATITUDE: "GPS_INVALID_COORDINATES",
                    INVALID_LONGITUDE: "GPS_INVALID_COORDINATES",
                    MISSING_GPS_ACCURACY: "GPS_ACCURACY_MISSING",
                    INVALID_GPS_ACCURACY: "GPS_INVALID_ACCURACY",
                    INVALID_GPS_TIMESTAMP: "GPS_TIMESTAMP_INVALID",
                    MISSING_GPS_TIMESTAMP: "GPS_TIMESTAMP_MISSING",
                    STALE_GPS_TIMESTAMP: "GPS_LOCATION_STALE",
                    FUTURE_GPS_TIMESTAMP: "GPS_TIMESTAMP_FUTURE",
                    OUT_OF_ORDER_GPS_TIMESTAMP: "GPS_UPDATE_OUT_OF_ORDER",
                    GPS_ACCURACY_TOO_POOR: "GPS_ACCURACY_TOO_POOR"
                }[error.message] || "GPS_TIMESTAMP_INVALID";
            }
            return res.status(400).json({
                success: false,
                code,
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
                code: "DELIVERY_BOY_PROFILE_NOT_FOUND",
                message: "Delivery boy profile not found"
            });
        }

        if (error.message === "GPS_UPDATE_VERIFICATION_FAILED") {
            return res.status(500).json({
                success: false,
                code: "GPS_UPDATE_VERIFICATION_FAILED",
                message: "Persisted GPS location could not be verified"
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
                code: "DELIVERY_BOY_INACTIVE",
                message: "Your delivery boy account is not active"
            });
        }

        if (error.message === "DELIVERY_BOY_OFFLINE") {
            return res.status(409).json({
                success: false,
                code: "DELIVERY_BOY_OFFLINE",
                message: "Delivery Partner is offline"
            });
        }

        // ======================================
        // SERVER ERROR
        // ======================================
        return res.status(500).json({
            success: false,
            code: "GPS_UPDATE_FAILED",
            message: "Failed to update delivery boy location"
        });
    }
};

export const updateMyDeliveryAvailability = async (req, res) => {
    try {
        const isAvailable =
            req.body.is_available === true ||
            req.body.is_available === 1 ||
            req.body.is_available === "1";
        const isOffline =
            req.body.is_available === false ||
            req.body.is_available === 0 ||
            req.body.is_available === "0";

        if (!isAvailable && !isOffline) {
            throw new Error("Availability must be true or false.");
        }

        if (isAvailable) {
            const hasGpsCoordinates =
                req.body.latitude !== undefined ||
                req.body.longitude !== undefined;
            await updateDeliveryBoyAvailabilityService(
                req.user.user_id,
                true,
                hasGpsCoordinates
                    ? {
                        latitude: req.body.latitude,
                        longitude: req.body.longitude,
                        accuracy: req.body.accuracy,
                        timestamp: req.body.timestamp
                    }
                    : null
            );
        } else {
            await updateDeliveryBoyAvailabilityService(
                req.user.user_id,
                false
            );
        }

        return res.status(200).json({
            success: true,
            message: "Availability updated successfully",
            data: {
                is_available: isAvailable ? 1 : 0
            }
        });
    } catch (error) {
        return res.status(error.statusCode || 400).json({
            success: false,
            code: error.code || "DELIVERY_BOY_AVAILABILITY_UPDATE_FAILED",
            message: error.message || "Unable to update availability"
        });
    }
};
