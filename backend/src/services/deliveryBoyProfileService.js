import validator from "validator";
import {
    getDeliveryPartnerProfile,
    updateDeliveryPartnerProfile
} from "../models/deliveryBoyProfileModel.js";

const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const allowedVehicleTypes = ["bicycle", "bike", "scooter", "other"];

export const getDeliveryPartnerProfileService = async (deliveryBoyId) => {
    const profile = await getDeliveryPartnerProfile(deliveryBoyId);
    if (!profile) {
        throw createError("Delivery Partner profile not found.", 404);
    }
    return profile;
};

export const updateDeliveryPartnerProfileService = async (
    deliveryBoyId,
    data
) => {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw createError("Invalid input data.");
    }

    const allowed = [
        "full_name",
        "phone",
        "vehicle_type",
        "vehicle_number",
        "driving_license_number",
        "profile_image"
    ];
    for (const key of Object.keys(data)) {
        if (!allowed.includes(key)) {
            throw createError(`Field '${key}' cannot be updated.`);
        }
    }

    const fullName =
        data.full_name === undefined ? undefined : data.full_name.trim();
    const phone =
        data.phone === undefined ? undefined : data.phone.trim();
    const vehicleType =
        data.vehicle_type === undefined ? undefined : data.vehicle_type;
    const vehicleNumber =
        data.vehicle_number === undefined
            ? undefined
            : data.vehicle_number?.trim() || null;
    const licenceNumber =
        data.driving_license_number === undefined
            ? undefined
            : data.driving_license_number?.trim() || null;
    const profileImage =
        data.profile_image === undefined
            ? undefined
            : data.profile_image?.trim() || null;

    if (
        fullName !== undefined &&
        (typeof fullName !== "string" ||
            fullName.length < 3 ||
            fullName.length > 100)
    ) {
        throw createError("Full name must contain 3 to 100 characters.");
    }
    if (
        phone !== undefined &&
        (typeof phone !== "string" ||
            phone.length > 15 ||
            !validator.isMobilePhone(phone, "any"))
    ) {
        throw createError("Please enter a valid phone number.");
    }
    if (
        vehicleType !== undefined &&
        !allowedVehicleTypes.includes(vehicleType)
    ) {
        throw createError("Invalid vehicle type.");
    }
    if (vehicleNumber !== undefined && String(vehicleNumber).length > 30) {
        throw createError("Vehicle number is invalid.");
    }
    if (
        licenceNumber !== undefined &&
        String(licenceNumber).length > 50
    ) {
        throw createError("Driving licence number is invalid.");
    }
    if (
        profileImage !== undefined &&
        profileImage !== null &&
        String(profileImage).length > 255
    ) {
        throw createError("Profile image path is invalid.");
    }

    const updated = await updateDeliveryPartnerProfile(deliveryBoyId, {
        fullName,
        phone,
        vehicleType,
        vehicleNumber,
        licenceNumber,
        profileImage
    });
    if (!updated) {
        throw createError("Delivery Partner profile not found.", 404);
    }
    return await getDeliveryPartnerProfile(deliveryBoyId);
};
