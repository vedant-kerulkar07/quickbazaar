import {
    deactivateShopDeliveryCoverage,
    getShopDeliveryCoverage,
    saveShopDeliveryCoverage
} from "../models/shopDeliveryCoverageModel.js";

const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const validateShopId = (value) => {
    if (
        !/^[1-9]\d*$/.test(String(value)) ||
        !Number.isSafeInteger(Number(value))
    ) {
        throw createError("Invalid shop ID.");
    }

    return Number(value);
};

const normalizePostalCodes = (postalCodes) => {
    if (postalCodes === undefined) {
        return [];
    }

    if (!Array.isArray(postalCodes) || postalCodes.length > 100) {
        throw createError(
            "Postal codes must be an array containing no more than 100 entries."
        );
    }

    const seen = new Set();
    return postalCodes.map((entry) => {
        if (
            !entry ||
            typeof entry !== "object" ||
            Array.isArray(entry) ||
            typeof entry.postal_code !== "string"
        ) {
            throw createError("Each postal code must be a valid object.");
        }

        if (
            entry.is_active !== undefined &&
            typeof entry.is_active !== "boolean"
        ) {
            throw createError("Postal code is_active must be a boolean.");
        }

        const postalCode = entry.postal_code.trim().toUpperCase();
        if (!/^[0-9]{6}$/.test(postalCode)) {
            throw createError("Postal codes must contain exactly 6 digits.");
        }

        if (seen.has(postalCode)) {
            throw createError("Duplicate postal codes are not allowed.");
        }
        seen.add(postalCode);

        return {
            postal_code: postalCode,
            is_active: entry.is_active !== false
        };
    });
};

const validateConfiguration = (data) => {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw createError("Coverage configuration is required.");
    }

    const allowedFields = new Set([
        "coverage_mode",
        "delivery_radius_meters",
        "postal_codes"
    ]);

    if (Object.keys(data).some((field) => !allowedFields.has(field))) {
        throw createError("Coverage configuration contains unsupported fields.");
    }

    const { coverage_mode } = data;
    if (!["postal", "radius", "combined"].includes(coverage_mode)) {
        throw createError("Coverage mode must be postal, radius, or combined.");
    }

    const postalCodes = normalizePostalCodes(data.postal_codes);
    const activePostalCodes = postalCodes.filter(
        (postalCode) => postalCode.is_active
    );

    let deliveryRadiusMeters = null;
    if (coverage_mode === "postal") {
        if (
            data.delivery_radius_meters !== undefined &&
            data.delivery_radius_meters !== null
        ) {
            throw createError("Postal coverage must not include a radius.");
        }
        if (activePostalCodes.length === 0) {
            throw createError(
                "Postal coverage requires at least one active postal code."
            );
        }
    } else {
        const radius = data.delivery_radius_meters;
        if (
            !Number.isInteger(radius) ||
            radius < 1 ||
            radius > 1000000
        ) {
            throw createError(
                "Delivery radius must be a whole number between 1 and 1000000 meters."
            );
        }
        deliveryRadiusMeters = radius;

        if (
            coverage_mode === "combined" &&
            activePostalCodes.length === 0
        ) {
            throw createError(
                "Combined coverage requires at least one active postal code."
            );
        }

        if (
            coverage_mode === "radius" &&
            postalCodes.length > 0
        ) {
            throw createError("Radius coverage must not include postal codes.");
        }
    }

    return {
        coverage_mode,
        delivery_radius_meters: deliveryRadiusMeters,
        postal_codes: postalCodes
    };
};

const mapModelError = (error) => {
    if (error.code === "SHOP_NOT_FOUND") {
        throw createError("Shop not found.", 404);
    }
    if (error.code === "SHOP_LOCATION_REQUIRED") {
        throw createError(
            "Shop must have valid latitude and longitude for radius coverage."
        );
    }
    if (error.code === "ACTIVE_POSTAL_REQUIRED") {
        throw createError(
            "Postal and combined coverage require at least one active postal code."
        );
    }
    throw error;
};

export const getShopDeliveryCoverageService = async (shopId) => {
    const validShopId = validateShopId(shopId);
    const result = await getShopDeliveryCoverage(validShopId);

    if (!result) {
        throw createError("Shop not found.", 404);
    }

    return result;
};

export const saveShopDeliveryCoverageService = async (
    shopId,
    data
) => {
    const validShopId = validateShopId(shopId);
    const configuration = validateConfiguration(data);

    try {
        return await saveShopDeliveryCoverage(
            validShopId,
            configuration
        );
    } catch (error) {
        mapModelError(error);
    }
};

export const deactivateShopDeliveryCoverageService = async (
    shopId
) => {
    const validShopId = validateShopId(shopId);

    try {
        return await deactivateShopDeliveryCoverage(validShopId);
    } catch (error) {
        mapModelError(error);
    }
};
