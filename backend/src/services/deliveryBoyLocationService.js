
import {
    updateDeliveryBoyLocation
} from "../models/deliveryBoyModel.js";

// ======================================
// UPDATE DELIVERY BOY LOCATION SERVICE
// ======================================
export const updateDeliveryBoyLocationService = async ({
    deliveryBoyId,
    latitude,
    longitude,
    accuracy,
    timestamp
}) => {
    let locationTimestamp = null;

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
        (typeof latitude === "string" && !latitude.trim()) ||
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
        (typeof longitude === "string" && !longitude.trim()) ||
        !Number.isFinite(Number(longitude)) ||
        Number(longitude) < -180 ||
        Number(longitude) > 180
    ) {
        throw new Error("INVALID_LONGITUDE");
    }

    // ======================================
    // VALIDATE GPS ACCURACY
    // ======================================
    // Accept low-accuracy GPS readings.
    // Reject only invalid or negative accuracy values.
    if (accuracy !== undefined && accuracy !== null && accuracy !== "") {
        const parsedAccuracy = Number(accuracy);

        if (
            !Number.isFinite(parsedAccuracy) ||
            parsedAccuracy < 0
        ) {
            throw new Error("INVALID_GPS_ACCURACY");
        }
    }

    // ======================================
    // VALIDATE GPS TIMESTAMP
    // ======================================
    if (timestamp !== undefined && timestamp !== null && timestamp !== "") {
        const parsedTimestamp = typeof timestamp === "number"
            ? timestamp
            : /^\d+$/.test(String(timestamp))
                ? Number(timestamp)
                : new Date(timestamp).getTime();

        if (!Number.isFinite(parsedTimestamp)) {
            throw new Error("INVALID_GPS_TIMESTAMP");
        }

        const timestampMs = String(parsedTimestamp).length === 10
            ? parsedTimestamp * 1000
            : parsedTimestamp;

        const ageMs = Date.now() - timestampMs;

        if (ageMs > 2 * 60 * 1000 || ageMs < -30 * 1000) {
            throw new Error("STALE_GPS_TIMESTAMP");
        }

        locationTimestamp = new Date(timestampMs);
    }

    // ======================================
    // UPDATE DELIVERY BOY LOCATION
    // ======================================
    const updated = await updateDeliveryBoyLocation(
        Number(deliveryBoyId),
        Number(latitude),
        Number(longitude),
        locationTimestamp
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
        timestamp: locationTimestamp?.toISOString() || null,
        accuracy: accuracy !== undefined && accuracy !== null && accuracy !== ""
            ? Number(accuracy)
            : null,
        message: "Location updated successfully"
    };
};
