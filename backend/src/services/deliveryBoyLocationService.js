
import {
    updateDeliveryBoyLocation
} from "../models/deliveryBoyModel.js";

export const normalizeDeliveryBoyLocation = ({
    latitude,
    longitude,
    accuracy,
    timestamp
}) => {
    let locationTimestamp = null;
    const MAX_ACCEPTABLE_GPS_ACCURACY_METERS = 5000;

    if (
        latitude === undefined ||
        latitude === null ||
        latitude === "" ||
        (typeof latitude === "string" && !latitude.trim()) ||
        !Number.isFinite(Number(latitude)) ||
        Number(latitude) < -90 ||
        Number(latitude) > 90
    ) {
        const error = new Error("INVALID_LATITUDE");
        error.code = "GPS_INVALID_COORDINATES";
        throw error;
    }

    if (
        longitude === undefined ||
        longitude === null ||
        longitude === "" ||
        (typeof longitude === "string" && !longitude.trim()) ||
        !Number.isFinite(Number(longitude)) ||
        Number(longitude) < -180 ||
        Number(longitude) > 180
    ) {
        const error = new Error("INVALID_LONGITUDE");
        error.code = "GPS_INVALID_COORDINATES";
        throw error;
    }

    if (accuracy === undefined || accuracy === null || accuracy === "") {
        const error = new Error("MISSING_GPS_ACCURACY");
        error.code = "GPS_ACCURACY_MISSING";
        throw error;
    }

    const parsedAccuracy = Number(accuracy);
    if (!Number.isFinite(parsedAccuracy) || parsedAccuracy < 0) {
        const error = new Error("INVALID_GPS_ACCURACY");
        error.code = "GPS_INVALID_ACCURACY";
        throw error;
    }
    if (parsedAccuracy > MAX_ACCEPTABLE_GPS_ACCURACY_METERS) {
        const error = new Error("GPS_ACCURACY_TOO_POOR");
        error.code = "GPS_ACCURACY_TOO_POOR";
        throw error;
    }

    if (timestamp === undefined || timestamp === null || timestamp === "") {
        const error = new Error("MISSING_GPS_TIMESTAMP");
        error.code = "GPS_TIMESTAMP_MISSING";
        throw error;
    }

    if (
        typeof timestamp !== "number" &&
        typeof timestamp !== "string"
    ) {
        const error = new Error("INVALID_GPS_TIMESTAMP");
        error.code = "GPS_TIMESTAMP_INVALID";
        throw error;
    }

    {
        const timestampText = String(timestamp).trim();
        if (!timestampText) {
            const error = new Error("INVALID_GPS_TIMESTAMP");
            error.code = "GPS_TIMESTAMP_INVALID";
            throw error;
        }

        let parsedTimestamp;
        if (/^\d+$/.test(timestampText)) {
            parsedTimestamp = Number(timestampText);
        } else {
            parsedTimestamp = new Date(timestampText).getTime();
        }

        if (!Number.isFinite(parsedTimestamp) || parsedTimestamp <= 0) {
            const error = new Error("INVALID_GPS_TIMESTAMP");
            error.code = "GPS_TIMESTAMP_INVALID";
            throw error;
        }

        const timestampMs = parsedTimestamp >= 100_000_000_000
            ? parsedTimestamp
            : parsedTimestamp * 1000;
        const ageMs = Date.now() - timestampMs;
        if (ageMs > 2 * 60 * 1000) {
            const error = new Error("STALE_GPS_TIMESTAMP");
            error.code = "GPS_LOCATION_STALE";
            throw error;
        }
        if (ageMs < -30 * 1000) {
            const error = new Error("FUTURE_GPS_TIMESTAMP");
            error.code = "GPS_TIMESTAMP_FUTURE";
            throw error;
        }
        locationTimestamp = new Date(timestampMs);
    }

    return {
        latitude: Number(latitude),
        longitude: Number(longitude),
        accuracy: accuracy !== undefined && accuracy !== null && accuracy !== ""
            ? Number(accuracy)
            : null,
        locationTimestamp
    };
};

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
    // ======================================
    // VALIDATE DELIVERY BOY ID
    // ======================================
    if (
        !Number.isInteger(Number(deliveryBoyId)) ||
        Number(deliveryBoyId) <= 0
    ) {
        throw new Error("INVALID_DELIVERY_BOY_ID");
    }

    const location = normalizeDeliveryBoyLocation({
        latitude,
        longitude,
        accuracy,
        timestamp
    });

    // ======================================
    // UPDATE DELIVERY BOY LOCATION
    // ======================================
    const updated = await updateDeliveryBoyLocation(
        Number(deliveryBoyId),
        location.latitude,
        location.longitude,
        location.locationTimestamp
    );

    if (!updated) {
        throw new Error("DELIVERY_BOY_PROFILE_NOT_FOUND");
    }

    // ======================================
    // SUCCESS RESPONSE
    // ======================================
    return {
        delivery_boy_id: Number(deliveryBoyId),
        latitude: location.latitude,
        longitude: location.longitude,
        timestamp: location.locationTimestamp?.toISOString() || null,
        accuracy: location.accuracy,
        message: "Location updated successfully"
    };
};
