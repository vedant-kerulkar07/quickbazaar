
import {
    updateDeliveryBoyLocation
} from "../models/deliveryBoyModel.js";

// ======================================
// UPDATE DELIVERY BOY LOCATION SERVICE
// ======================================
export const updateDeliveryBoyLocationService = async ({
    deliveryBoyId,
    latitude,
    longitude
}) => {

    // ======================================
    // VALIDATE DELIVERY BOY ID
    // ======================================
    if (
        !Number.isInteger(Number(deliveryBoyId)) ||
        Number(deliveryBoyId) <= 0
    ) {
        throw new Error("INVALID_DELIVERY_BOY_ID");
    }

    // ======================================
    // VALIDATE LATITUDE
    // ======================================
    if (
        latitude === undefined ||
        latitude === null ||
        latitude === "" ||
        !Number.isFinite(Number(latitude)) ||
        Number(latitude) < -90 ||
        Number(latitude) > 90
    ) {
        throw new Error("INVALID_LATITUDE");
    }

    // ======================================
    // VALIDATE LONGITUDE
    // ======================================
    if (
        longitude === undefined ||
        longitude === null ||
        longitude === "" ||
        !Number.isFinite(Number(longitude)) ||
        Number(longitude) < -180 ||
        Number(longitude) > 180
    ) {
        throw new Error("INVALID_LONGITUDE");
    }

    // ======================================
    // UPDATE DELIVERY BOY LOCATION
    // ======================================
    const updated = await updateDeliveryBoyLocation(
        Number(deliveryBoyId),
        Number(latitude),
        Number(longitude)
    );

    if (!updated) {
        throw new Error("DELIVERY_BOY_PROFILE_NOT_FOUND");
    }

    // ======================================
    // SUCCESS RESPONSE
    // ======================================
    return {
        delivery_boy_id: Number(deliveryBoyId),
        latitude: Number(latitude),
        longitude: Number(longitude),
        message: "Location updated successfully"
    };
};
